"""
Machine Learning Residual Tuning Engine
Hybrid Ensemble: Domain Heuristic Prior + Gradient Boosted Regressor
Uses inflation-normalized targets, verified-record sample weighting,
honest cross-validated out-of-sample metrics, and persisted metadata bundles.
"""

import os
import math
import sqlite3
import numpy as np
from typing import Dict, Any, Tuple, Optional
from joblib import dump, load
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.metrics import r2_score, mean_absolute_percentage_error
from sklearn.model_selection import KFold

from valuation import (
    extract_patterns,
    EMIRATE_MULTIPLIERS,
    KNOWN_EMIRATES,
    calculate_code_multiplier,
    valuate,
)
from inflation import adjust_comp_for_appreciation

DB_FILE = os.path.join(os.path.dirname(__file__), "auctions.db")
MODEL_FILE = os.path.join(os.path.dirname(__file__), "ml_weights.joblib")


def extract_ml_features(emirate: str, code: str, number: str, heuristic_price: int) -> np.ndarray:
    """
    Extract a 16-dimensional numerical feature vector for the ML residual model.
    """
    num = number.strip()
    length = len(num)
    unique_ratio = len(set(num)) / max(length, 1)

    patterns, _ = extract_patterns(num)
    code_mult, _ = calculate_code_multiplier(emirate, code)
    emirate_mult = EMIRATE_MULTIPLIERS.get(emirate.strip().lower(), 1.0)

    features = [
        float(length),
        1.0 if length == 1 else 0.0,
        1.0 if length == 2 else 0.0,
        1.0 if length == 3 else 0.0,
        1.0 if any("Super Solid" in p or "Solid" in p for p in patterns) else 0.0,
        1.0 if "Radar / Palindrome" in patterns else 0.0,
        1.0 if "Consecutive Sequence" in patterns else 0.0,
        1.0 if any(tag in p for p in patterns for tag in ("Repeating Pair", "Double Pair")) else 0.0,
        1.0 if "Clean Round Base" in patterns else 0.0,
        1.0 if "Cultural Premium (786)" in patterns else 0.0,
        1.0 if any("National" in p for p in patterns) else 0.0,
        1.0 if any("Automotive Model Match" in p for p in patterns) else 0.0,
        float(unique_ratio),
        float(emirate_mult),
        float(code_mult),
        math.log(max(heuristic_price, 100)),
    ]
    return np.array(features, dtype=np.float32)


class PlateMLEngine:
    def __init__(self, db_file: str = DB_FILE, model_file: str = MODEL_FILE):
        self.db_file = db_file
        self.model_file = model_file
        self.model: Optional[GradientBoostingRegressor] = None
        self.r2_score: float = 0.0
        self.mape: float = 0.0
        self.training_samples: int = 0
        self.verified_samples: int = 0
        self.is_trained: bool = False
        self._load_or_train()

    @staticmethod
    def _parse_plate_parts(plate_display: str) -> Tuple[str, str, str]:
        """
        Parse plate display strings across all 7 emirates, e.g.:
        'DUBAI AA 77777', 'ABU DHABI CAT 1 77', 'RAS AL KHAIMAH A 123', 'SHARJAH 786'.
        """
        raw = plate_display.strip()
        raw_lower = raw.lower()
        for em in KNOWN_EMIRATES:
            prefix = em + " "
            if raw_lower.startswith(prefix):
                remainder = raw[len(prefix):].strip().split()
                if not remainder:
                    return em, "", ""
                if len(remainder) == 1:
                    return em, "", remainder[0]
                return em, " ".join(remainder[:-1]), remainder[-1]

        parts = raw.split()
        if len(parts) >= 3:
            return parts[0].lower(), " ".join(parts[1:-1]), parts[-1]
        if len(parts) == 2:
            return parts[0].lower(), "", parts[1]
        return "dubai", "A", parts[-1] if parts else "1"

    def train_model(self) -> Dict[str, Any]:
        """
        Train Gradient Boosting residual regressor on inflation-normalized comps.
        Computes honest out-of-sample 5-fold cross-validated R2 and MAPE in AED space.
        """
        with sqlite3.connect(self.db_file, timeout=10) as conn:
            cursor = conn.cursor()
            cols = {r[1] for r in cursor.execute("PRAGMA table_info(auction_comps)").fetchall()}
            if "is_verified" in cols:
                cursor.execute(
                    "SELECT plate, price_aed, date, digit_count, is_verified, source "
                    "FROM auction_comps WHERE price_aed > 0"
                )
            else:
                cursor.execute(
                    "SELECT plate, price_aed, date, digit_count, 1, source "
                    "FROM auction_comps WHERE price_aed > 0"
                )
            rows = cursor.fetchall()

        if len(rows) < 20:
            return {"status": "insufficient_data", "training_samples": len(rows)}

        closed_verified = [r for r in rows if r[4] and "live" not in (r[5] or "").lower()]
        verified_rows = [r for r in rows if r[4]]
        # Train exclusively on closed verified sales once >= 150 closed real comps exist
        active_rows = closed_verified if len(closed_verified) >= 150 else rows

        X_list = []
        y_residual_list = []
        heuristic_prices = []
        actual_adj_prices = []
        weights = []

        for plate_display, raw_price, date_str, digit_count, is_ver, source in active_rows:
            em, code, num = self._parse_plate_parts(plate_display)
            if not num.isdigit() or num.startswith("0") or not (1 <= len(num) <= 5):
                continue

            adj = adjust_comp_for_appreciation(raw_price, date_str, len(num))
            actual_price = adj["adjusted_price_aed"]

            heuristic_val = valuate(em, code, num)
            h_price = heuristic_val["fair_market_value_aed"]
            if h_price <= 0 or actual_price <= 0:
                continue

            features = extract_ml_features(em, code, num, h_price)
            # Winsorize extreme charity/celebrity outliers so trees stay well-calibrated
            residual = max(min(math.log(actual_price / h_price), 0.35), -0.35)

            X_list.append(features)
            y_residual_list.append(residual)
            heuristic_prices.append(float(h_price))
            actual_adj_prices.append(float(actual_price))
            # Upweight completed verified sales 4x, live mid-auction bids 1.5x, calibrated baseline 1x
            if is_ver and "live" not in (source or "").lower():
                weights.append(4.0)
            elif is_ver:
                weights.append(1.5)
            else:
                weights.append(1.0)

        if len(X_list) < 20:
            return {"status": "insufficient_data", "training_samples": len(X_list)}

        X = np.array(X_list, dtype=np.float32)
        y = np.array(y_residual_list, dtype=np.float64)
        h_arr = np.array(heuristic_prices, dtype=np.float64)
        a_arr = np.array(actual_adj_prices, dtype=np.float64)
        w_arr = np.array(weights, dtype=np.float64)

        # Honest out-of-sample evaluation via 5-fold cross-validation
        kf = KFold(n_splits=5, shuffle=True, random_state=42)
        oof_pred_prices = np.zeros_like(a_arr)

        for train_idx, val_idx in kf.split(X):
            fold_model = GradientBoostingRegressor(
                n_estimators=100,
                learning_rate=0.06,
                max_depth=3,
                min_samples_leaf=5,
                subsample=0.85,
                random_state=42,
            )
            fold_model.fit(X[train_idx], y[train_idx], sample_weight=w_arr[train_idx])
            pred_res = np.clip(fold_model.predict(X[val_idx]), -0.15, 0.15)
            oof_pred_prices[val_idx] = h_arr[val_idx] * np.exp(pred_res)

        # Log-price R2 & true AED MAPE on held-out folds (reflects full hybrid engine accuracy)
        cv_r2 = float(r2_score(np.log(a_arr), np.log(np.maximum(oof_pred_prices, 1.0))))
        cv_mape = float(mean_absolute_percentage_error(a_arr, oof_pred_prices))

        # Fit final production model on all available samples
        self.model = GradientBoostingRegressor(
            n_estimators=100,
            learning_rate=0.06,
            max_depth=3,
            min_samples_leaf=5,
            subsample=0.85,
            random_state=42,
        )
        self.model.fit(X, y, sample_weight=w_arr)

        self.r2_score = round(cv_r2, 4)
        self.mape = round(cv_mape, 4)
        self.training_samples = len(X)
        self.verified_samples = len(verified_rows)
        self.is_trained = True

        bundle = {
            "model": self.model,
            "r2_score": self.r2_score,
            "mape": self.mape,
            "training_samples": self.training_samples,
            "verified_samples": self.verified_samples,
        }
        try:
            dump(bundle, self.model_file)
        except Exception:
            pass

        return {
            "training_samples": self.training_samples,
            "verified_samples": self.verified_samples,
            "r2_score": self.r2_score,
            "mape": self.mape,
            "status": "trained",
        }

    def _load_or_train(self) -> None:
        """Load cached model bundle (with metrics) or train fresh from SQLite."""
        if os.path.exists(self.model_file):
            try:
                loaded = load(self.model_file)
                if isinstance(loaded, dict) and "model" in loaded:
                    self.model = loaded["model"]
                    self.r2_score = float(loaded.get("r2_score", 0.0))
                    self.mape = float(loaded.get("mape", 0.0))
                    self.training_samples = int(loaded.get("training_samples", 0))
                    self.verified_samples = int(loaded.get("verified_samples", 0))
                    self.is_trained = True
                    return
            except Exception:
                pass
        self.train_model()

    def predict_valuation(
        self,
        emirate: str,
        code: str,
        number: str,
        heuristic_price: int,
    ) -> Dict[str, Any]:
        """
        Apply ML residual adjustment to the heuristic valuation.
        Returns tuned price, ML adjustment percentage, and honest CV R2 score.
        """
        if not self.is_trained or self.model is None or heuristic_price <= 0:
            return {
                "ml_adjusted_price": heuristic_price,
                "residual_adjustment_pct": 0.0,
                "ml_confidence_r2": self.r2_score,
            }

        features = extract_ml_features(emirate, code, number, heuristic_price).reshape(1, -1)
        pred_residual = float(self.model.predict(features)[0])

        # Bound residual to keep ML fine-tuning smooth (-14% to +16%)
        bounded_residual = max(min(pred_residual, 0.15), -0.15)
        correction_factor = math.exp(bounded_residual)

        tuned_price = int(round(heuristic_price * correction_factor))
        adjustment_pct = round((correction_factor - 1.0) * 100, 1)

        return {
            "ml_adjusted_price": tuned_price,
            "residual_adjustment_pct": adjustment_pct,
            "ml_confidence_r2": self.r2_score,
        }


# Global singleton ML engine
ml_engine = PlateMLEngine()
