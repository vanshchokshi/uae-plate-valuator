import os
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException, Query, BackgroundTasks, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from valuation import (
    valuate,
    validate_plate_number,
    normalize_plate_display,
    get_alternate_plate_displays,
    calculate_price_tiers,
    calculate_price_range,
    calculate_code_multiplier,
    get_primary_pattern_family,
    EMIRATE_MULTIPLIERS,
)
from database import db
from live_lookup import search_live_auction, probe_live_auction_inventory, can_trigger_sync
from sources.aggregator import multi_source_aggregator
from inflation import adjust_comp_for_appreciation, get_current_market_year
from ml_engine import ml_engine

app = FastAPI(
    title="UAE Plate Valuation Engine",
    description=(
        "ML-enhanced market intelligence engine cross-referencing Dubai RTA, "
        "Emirates Auction, Dubizzle & luxury dealerships with dynamic market appreciation indexing."
    ),
    version="3.1.0",
)

# Configurable CORS origins via ALLOWED_ORIGINS env var (defaults to * for local Expo/web dev)
_raw_origins = os.getenv("ALLOWED_ORIGINS", "*").strip()
_allowed_origins = ["*"] if _raw_origins == "*" else [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PlateRequest(BaseModel):
    emirate: str = Field(default="Dubai", json_schema_extra={"example": "Dubai"})
    code: str = Field(default="", json_schema_extra={"example": "A"})
    number: str = Field(..., json_schema_extra={"example": "333"})
    check_live: bool = Field(
        default=False,
        description="Whether to probe live auction platforms if missing from DB",
    )


class AuctionComp(BaseModel):
    plate: str
    price_aed: int
    date: str
    source: str
    adjusted_price_aed: int
    appreciation_pct: float
    sale_year: int
    is_verified: bool = True


class ValuationBreakdown(BaseModel):
    base_value_aed: int
    emirate_multiplier: float
    code_multiplier: float
    pattern_multiplier: float
    digit_desirability: float
    heuristic_value_aed: int
    ml_adjustment_pct: float


class PlateResponse(BaseModel):
    plate_display: str
    emirate: str
    code: str
    number: str
    digit_count: int
    patterns: List[str]
    fair_market_value_aed: int
    low_estimate_aed: int
    high_estimate_aed: int
    liquidation_value_aed: int
    dealer_ask_aed: int
    confidence_score: float
    comps: List[AuctionComp]
    matched_source: Optional[str] = None
    matched_verified: bool = False
    is_live_listing: bool = False
    is_standard_issue: bool = False
    market_tier: str = "collector"
    registration_fee_note: Optional[str] = None
    # Advanced Intelligence Metrics
    ml_enhanced: bool = False
    ml_confidence_r2: float
    ml_adjustment_pct: float = 0.0
    appreciation_adjusted: bool = False
    breakdown: ValuationBreakdown
    # Backward compatibility fields
    estimated_value: int
    comparable_count: int


def run_valuation_pipeline(
    emirate: str,
    code: str,
    number: str,
    check_live: bool = False,
) -> Dict[str, Any]:
    """
    Shared end-to-end valuation pipeline used by both the REST API and FastMCP server.
    """
    num = number.strip()
    raw_code = code.strip()
    emirate_clean = emirate.strip().lower()
    current_year = get_current_market_year()

    if emirate_clean not in EMIRATE_MULTIPLIERS:
        valid = ", ".join(e.title() for e in EMIRATE_MULTIPLIERS)
        raise ValueError(f"Unsupported emirate '{emirate}'. Valid UAE emirates: {valid}.")

    num_err = validate_plate_number(num)
    if num_err:
        raise ValueError(num_err)

    # Sharjah allows uncoded classic plates; Abu Dhabi allows uncoded 1-digit heritage plates
    code_optional = emirate_clean == "sharjah" or (emirate_clean == "abu dhabi" and len(num) == 1)
    if not raw_code and not code_optional:
        raise ValueError("Plate code or category is required for this emirate.")

    _, display_code, canonical_display = normalize_plate_display(emirate_clean, raw_code, num)
    alt_displays = get_alternate_plate_displays(emirate_clean, raw_code, num)

    exact_price: Optional[int] = None
    matched_source: Optional[str] = None
    matched_verified = False
    is_live_listing = False
    appreciation_adjusted = False

    # 1. Check local SQLite database using normalized & alternate plate displays
    exact_comp = db.fetch_exact_match(canonical_display, alternate_displays=alt_displays)
    if exact_comp:
        orig_price = exact_comp["price_aed"]
        matched_source = exact_comp["source"]
        matched_verified = bool(exact_comp.get("is_verified", True))
        adj = adjust_comp_for_appreciation(orig_price, exact_comp["date"], len(num))
        exact_price = adj["adjusted_price_aed"]
        if adj["appreciation_pct"] > 0:
            appreciation_adjusted = True
    else:
        # Check curated multi-source providers directly
        multi_match = multi_source_aggregator.search_all_sources(emirate_clean, raw_code, num)
        if multi_match:
            orig_price = multi_match["price_aed"]
            matched_source = multi_match["source"]
            matched_verified = True
            adj = adjust_comp_for_appreciation(orig_price, multi_match["date"], len(num))
            exact_price = adj["adjusted_price_aed"]
            if adj["appreciation_pct"] > 0:
                appreciation_adjusted = True

    # 2. If not found in static records and live crawl requested, probe live auction inventory
    if not exact_price and check_live:
        live_result = search_live_auction(
            emirate=emirate_clean,
            code=raw_code,
            number=num,
            allow_live_crawl=True,
        )
        if live_result:
            exact_price = live_result.get("price_aed")
            matched_source = live_result.get("source", "Emirates Auction Live Active")
            matched_verified = True
            is_live_listing = True

    # 3. Compute baseline heuristic valuation (only override with exact comp if verified ground truth)
    verified_exact_price = exact_price if (exact_price and matched_verified) else None
    valuation_data = valuate(
        emirate=emirate_clean,
        code=raw_code,
        number=num,
        exact_comp_price=verified_exact_price,
    )
    final_fair = valuation_data["fair_market_value_aed"]
    breakdown = dict(valuation_data["breakdown"])
    is_standard_issue = bool(valuation_data.get("is_standard_issue", False))
    market_tier = valuation_data.get("market_tier", "collector")
    registration_fee_note = valuation_data.get("registration_fee_note")
    ml_used = False
    ml_adjustment_pct = 0.0

    # 4. If standard government issue (no resale premium & no verified exact sale),
    #    return honest AED 0 valuation with zero ML tuning, zero peer blending, and no misleading comps.
    confidence_score = valuation_data["confidence_score"]
    if is_standard_issue and not verified_exact_price:
        final_fair = 0
        low_est = 0
        high_est = 0
        liquidation_val = 0
        dealer_ask_val = 0
        comps_out = []
        display_patterns = list(valuation_data["patterns"])
    elif market_tier == "code_premium" and not verified_exact_price:
        # Rare vintage code on an ordinary 5-digit number: keep standalone code value clean
        # without inflating it via ML residuals or unrelated 5-digit auction comps.
        liquidation_val, dealer_ask_val = calculate_price_tiers(final_fair)
        low_est, high_est = calculate_price_range(final_fair, confidence_score)
        comps_out = []
        display_patterns = list(valuation_data["patterns"])
    else:
        if not verified_exact_price and final_fair > 0:
            if ml_engine.is_trained:
                ml_res = ml_engine.predict_valuation(
                    emirate=emirate_clean,
                    code=display_code,
                    number=num,
                    heuristic_price=final_fair,
                )
                final_fair = ml_res["ml_adjusted_price"]
                ml_adjustment_pct = ml_res["residual_adjustment_pct"]
                breakdown["ml_adjustment_pct"] = ml_adjustment_pct
                ml_used = True

            # Verified peer comparable anchoring (same emirate + digit count + pattern family)
            target_family = get_primary_pattern_family(num)
            if not (len(num) == 5 and target_family == "standard"):
                verified_peers = db.get_comps(
                    emirate=emirate_clean,
                    digit_count=len(num),
                    verified_only=True,
                    limit=50,
                )
                peer_implied_prices = []
                target_code_mult, _ = calculate_code_multiplier(emirate_clean, raw_code)
                for p in verified_peers:
                    if "live" in (p.get("source") or "").lower():
                        continue
                    peer_em, peer_code, peer_num = ml_engine._parse_plate_parts(p["plate"])
                    if not peer_num.isdigit():
                        continue
                    if get_primary_pattern_family(peer_num) != target_family:
                        continue
                    peer_adj = adjust_comp_for_appreciation(p["price_aed"], p["date"], len(peer_num))
                    peer_code_mult, _ = calculate_code_multiplier(peer_em, peer_code)
                    code_ratio = target_code_mult / max(peer_code_mult, 0.5)
                    peer_implied_prices.append(peer_adj["adjusted_price_aed"] * code_ratio)

                if peer_implied_prices:
                    peer_implied_prices.sort()
                    mid = len(peer_implied_prices) // 2
                    peer_median = (
                        peer_implied_prices[mid]
                        if len(peer_implied_prices) % 2 == 1
                        else (peer_implied_prices[mid - 1] + peer_implied_prices[mid]) / 2.0
                    )
                    blend_weight = min(0.20 + 0.10 * len(peer_implied_prices), 0.40)
                    final_fair = int(round(final_fair * (1.0 - blend_weight) + peer_median * blend_weight))
                    confidence_score = min(round(confidence_score + 0.04, 2), 0.96)

        # Single source of truth for liquidation, ask, and low/high range
        liquidation_val, dealer_ask_val = calculate_price_tiers(final_fair)
        low_est, high_est = calculate_price_range(final_fair, confidence_score)

        display_patterns = list(valuation_data["patterns"])
        if matched_source and matched_verified:
            display_patterns.insert(0, f"Ground Truth: {matched_source}")
        elif is_live_listing:
            display_patterns.insert(0, "Emirates Auction Live Active Listing")

        if appreciation_adjusted and matched_verified:
            display_patterns.append(f"Indexed for {current_year} Market Appreciation")

        # 5. Fetch nearest price comps (sorted by inflation-adjusted proximity, excluding self)
        nearest_raw = db.fetch_nearest_comps(
            emirate=valuation_data["emirate"],
            digit_count=valuation_data["digit_count"],
            target_price=final_fair,
            limit=3,
            exclude_plate=valuation_data["plate_display"],
        )

        comps_out = []
        for c in nearest_raw:
            c_adj = adjust_comp_for_appreciation(c["price_aed"], c["date"], c["digit_count"])
            comps_out.append({
                "plate": c["plate"],
                "price_aed": c["price_aed"],
                "date": c["date"],
                "source": c["source"],
                "adjusted_price_aed": c_adj["adjusted_price_aed"],
                "appreciation_pct": c_adj["appreciation_pct"],
                "sale_year": c_adj["sale_year"],
                "is_verified": bool(c.get("is_verified", True)),
            })

    return {
        "plate_display": valuation_data["plate_display"],
        "emirate": valuation_data["emirate"],
        "code": valuation_data["code"],
        "number": valuation_data["number"],
        "digit_count": valuation_data["digit_count"],
        "patterns": display_patterns,
        "fair_market_value_aed": final_fair,
        "low_estimate_aed": low_est,
        "high_estimate_aed": high_est,
        "liquidation_value_aed": liquidation_val,
        "dealer_ask_aed": dealer_ask_val,
        "confidence_score": confidence_score,
        "comps": comps_out,
        "matched_source": matched_source if matched_verified else None,
        "matched_verified": matched_verified,
        "is_live_listing": is_live_listing,
        "is_standard_issue": is_standard_issue,
        "market_tier": market_tier,
        "registration_fee_note": registration_fee_note,
        "ml_enhanced": ml_used,
        "ml_confidence_r2": ml_engine.r2_score,
        "ml_adjustment_pct": ml_adjustment_pct,
        "appreciation_adjusted": appreciation_adjusted and matched_verified,
        "breakdown": breakdown,
        "estimated_value": final_fair,
        "comparable_count": len(comps_out),
    }


@app.api_route("/health", methods=["GET", "HEAD"])
def health_check():
    """Health check endpoint reporting SQLite metrics, verified volume, and honest ML stats."""
    return {
        "status": "healthy",
        "database": "sqlite",
        "comps_in_db": db.count_comps(),
        "verified_comps_in_db": db.count_comps(verified_only=True),
        "ml_engine_trained": ml_engine.is_trained,
        "ml_r2_score": ml_engine.r2_score,
        "ml_mape": ml_engine.mape,
        "current_market_year": get_current_market_year(),
    }


@app.get("/sources")
@app.get("/v1/sources")
def list_sources():
    """List all connected market data sources and database records breakdown."""
    return {
        "active_providers": multi_source_aggregator.list_sources(),
        "database_breakdown": db.count_by_source(),
        "total_comps": db.count_comps(),
        "verified_comps": db.count_comps(verified_only=True),
    }


@app.post("/v1/live-sync")
def trigger_live_sync(
    background_tasks: BackgroundTasks,
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
):
    """
    Trigger an on-demand background scan of Emirates Auction live active inventory.
    Protected by optional ADMIN_API_KEY env var and a cooldown guard to prevent DoS.
    """
    required_key = os.getenv("ADMIN_API_KEY", "").strip()
    if required_key and x_api_key != required_key:
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key.")

    if not can_trigger_sync():
        raise HTTPException(
            status_code=429,
            detail="Live sync recently executed or currently running. Please wait before retrying.",
        )

    background_tasks.add_task(probe_live_auction_inventory)
    return {"status": "Live auction synchronization initiated in background."}


@app.get("/comps")
@app.get("/v1/comps")
def get_comps(
    emirate: Optional[str] = Query(None, description="Optional filter by emirate (e.g. dubai, abu dhabi, sharjah)"),
    source: Optional[str] = Query(None, description="Optional filter by source (e.g. RTA, Emirates Auction, Dubizzle)"),
    digit_count: Optional[int] = Query(None, ge=1, le=5, description="Optional filter by plate digit count (1-5)"),
    search: Optional[str] = Query(None, max_length=32, description="Optional substring filter on plate display"),
    verified_only: bool = Query(False, description="Return only verified official auction/dealer records"),
    limit: int = Query(50, ge=1, le=100),
):
    """Retrieve historical and live auction comparable records with dynamic market appreciation indexing."""
    try:
        raw_data = db.get_comps(
            emirate=emirate,
            source=source,
            digit_count=digit_count,
            search=search,
            verified_only=verified_only,
            limit=limit,
        )
        enriched = []
        for c in raw_data:
            adj = adjust_comp_for_appreciation(c["price_aed"], c["date"], c["digit_count"])
            enriched.append({
                **c,
                "adjusted_price_aed": adj["adjusted_price_aed"],
                "appreciation_pct": adj["appreciation_pct"],
                "sale_year": adj["sale_year"],
            })
        return {
            "data": enriched,
            "count": len(enriched),
            "database": "sqlite",
            "current_year": get_current_market_year(),
        }
    except Exception:
        raise HTTPException(status_code=500, detail="Failed to retrieve auction comps.")


@app.post("/v1/evaluate", response_model=PlateResponse)
def evaluate_plate(payload: PlateRequest):
    """
    Institutional-Grade Multi-Source Valuation:
    1. Normalizes plate codes across all 7 UAE emirates and cross-references SQLite & curated archives.
    2. Indexes historical auction clearing prices for compound market appreciation to the current year.
    3. Applies heuristic valuation + Gradient Boosted ML residual tuning when no verified exact comp exists.
    """
    try:
        result = run_valuation_pipeline(
            emirate=payload.emirate,
            code=payload.code,
            number=payload.number,
            check_live=payload.check_live,
        )
        return PlateResponse(**result)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/valuate", response_model=PlateResponse)
def valuate_plate_get(
    plate: str = Query(..., description="Plate number, e.g. 333 or 77777"),
    code: str = Query("", description="Plate code, e.g. A, AA, or CAT 1 (optional for Sharjah)"),
    emirate: str = Query("dubai", description="Emirate name (dubai, abu dhabi, sharjah, etc.)"),
    check_live: bool = Query(False, description="Check live active auction inventory if missing from DB"),
):
    """
    GET valuation endpoint providing full backwards compatibility with query parameters.
    """
    req = PlateRequest(emirate=emirate, code=code, number=plate, check_live=check_live)
    return evaluate_plate(req)
