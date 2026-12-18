"""
SQLite Database Layer for UAE Plate Valuator.
Fast, embedded database with WAL concurrency, verified-record tracking,
and inflation-aware nearest-comparable retrieval.
"""

import os
import sqlite3
from contextlib import contextmanager
from typing import List, Dict, Any, Optional, Iterator

from sources.aggregator import multi_source_aggregator
from inflation import adjust_comp_for_appreciation, parse_year_from_date

DB_FILE = os.path.join(os.path.dirname(__file__), "auctions.db")


def init_sqlite(db_path: str = DB_FILE) -> None:
    """Ensure SQLite DB exists with schema, WAL mode, indexes, and multi-source benchmarks."""
    with sqlite3.connect(db_path, timeout=10) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA busy_timeout=10000;")
        cursor = conn.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS auction_comps (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                emirate TEXT NOT NULL,
                digit_count INTEGER NOT NULL,
                plate TEXT NOT NULL,
                price_aed INTEGER NOT NULL,
                date TEXT NOT NULL,
                source TEXT NOT NULL,
                is_verified INTEGER NOT NULL DEFAULT 1,
                UNIQUE(plate, price_aed, date)
            )
        """)

        # Schema migration for existing databases missing is_verified
        existing_cols = {
            row[1] for row in cursor.execute("PRAGMA table_info(auction_comps)").fetchall()
        }
        if "is_verified" not in existing_cols:
            cursor.execute(
                "ALTER TABLE auction_comps ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 1"
            )

        # Performance indexes for sub-millisecond queries
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_comps_emirate_digits "
            "ON auction_comps(emirate, digit_count, price_aed)"
        )
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_comps_plate ON auction_comps(plate)"
        )
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS idx_comps_verified ON auction_comps(is_verified)"
        )

        # Seed verified multi-source benchmark comps from RTA, Emirates Auction, and Dealerships
        benchmarks = multi_source_aggregator.get_all_benchmark_comps(limit=200)
        cursor.executemany(
            """
            INSERT OR IGNORE INTO auction_comps
                (emirate, digit_count, plate, price_aed, date, source, is_verified)
            VALUES (?, ?, ?, ?, ?, ?, 1)
            """,
            [
                (
                    b["emirate"],
                    b["digit_count"],
                    b["plate"],
                    b["price_aed"],
                    b["date"],
                    b["source"],
                )
                for b in benchmarks
            ],
        )
        conn.commit()


class DatabaseRepository:
    def __init__(self, db_file: str = DB_FILE):
        self.db_file = db_file
        init_sqlite(self.db_file)

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_file, timeout=10)
        try:
            conn.execute("PRAGMA busy_timeout=10000;")
            yield conn
        finally:
            conn.close()

    def count_comps(self, verified_only: bool = False) -> int:
        """Return total count of comparable plates stored."""
        with self._connect() as conn:
            cursor = conn.cursor()
            if verified_only:
                cursor.execute("SELECT COUNT(*) FROM auction_comps WHERE is_verified = 1")
            else:
                cursor.execute("SELECT COUNT(*) FROM auction_comps")
            return int(cursor.fetchone()[0])

    def count_by_source(self) -> List[Dict[str, Any]]:
        """Return breakdown of records by source."""
        with self._connect() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT source, COUNT(*), SUM(is_verified) "
                "FROM auction_comps GROUP BY source ORDER BY COUNT(*) DESC"
            )
            rows = cursor.fetchall()
            return [
                {"source": r[0], "count": r[1], "verified_count": int(r[2] or 0)}
                for r in rows
            ]

    def get_comps(
        self,
        emirate: Optional[str] = None,
        source: Optional[str] = None,
        digit_count: Optional[int] = None,
        search: Optional[str] = None,
        verified_only: bool = False,
        limit: int = 50,
    ) -> List[Dict[str, Any]]:
        """Fetch auction comps from SQLite with optional filters."""
        with self._connect() as conn:
            cursor = conn.cursor()
            query = (
                "SELECT id, emirate, digit_count, plate, price_aed, date, source, is_verified "
                "FROM auction_comps WHERE 1=1"
            )
            params: List[Any] = []

            if emirate:
                query += " AND lower(emirate) = ?"
                params.append(emirate.strip().lower())
            if source:
                query += " AND lower(source) LIKE ?"
                params.append(f"%{source.strip().lower()}%")
            if digit_count is not None:
                query += " AND digit_count = ?"
                params.append(int(digit_count))
            if search:
                query += " AND upper(plate) LIKE ?"
                params.append(f"%{search.strip().upper()}%")
            if verified_only:
                query += " AND is_verified = 1"

            query += " ORDER BY is_verified DESC, id DESC LIMIT ?"
            params.append(limit)

            cursor.execute(query, tuple(params))
            rows = cursor.fetchall()
            return [
                {
                    "id": r[0],
                    "emirate": r[1],
                    "digit_count": r[2],
                    "plate": r[3],
                    "price_aed": r[4],
                    "date": r[5],
                    "source": r[6],
                    "is_verified": bool(r[7]),
                }
                for r in rows
            ]

    def fetch_exact_match(
        self,
        plate_display: str,
        alternate_displays: Optional[List[str]] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Check for exact comp across database for this plate.
        Prefers verified records and the most recent sale year when multiple sales exist.
        """
        candidates = [plate_display.strip().upper()]
        if alternate_displays:
            for alt in alternate_displays:
                alt_u = alt.strip().upper()
                if alt_u and alt_u not in candidates:
                    candidates.append(alt_u)

        placeholders = ",".join("?" for _ in candidates)
        with self._connect() as conn:
            cursor = conn.cursor()
            cursor.execute(
                f"SELECT plate, price_aed, date, source, is_verified, id "
                f"FROM auction_comps WHERE upper(plate) IN ({placeholders})",
                tuple(candidates),
            )
            rows = cursor.fetchall()

        if not rows:
            return None

        # Sort by verified first, then latest sale year, then latest inserted id
        rows.sort(
            key=lambda r: (
                int(r[4] or 0),
                parse_year_from_date(r[2]) or 0,
                r[5],
            ),
            reverse=True,
        )
        best = rows[0]
        return {
            "plate": best[0],
            "price_aed": best[1],
            "date": best[2],
            "source": best[3],
            "is_verified": bool(best[4]),
        }

    def fetch_nearest_comps(
        self,
        emirate: str,
        digit_count: int,
        target_price: int,
        limit: int = 3,
        exclude_plate: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Fetch nearest comparable plates sorted by inflation-adjusted 2026 price proximity.
        Excludes the queried plate itself when provided.
        """
        exclude_upper = exclude_plate.strip().upper() if exclude_plate else None

        with self._connect() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT plate, price_aed, date, source, digit_count, is_verified "
                "FROM auction_comps WHERE lower(emirate) = ? AND digit_count = ?",
                (emirate.strip().lower(), digit_count),
            )
            rows = cursor.fetchall()

            if len(rows) < limit:
                cursor.execute(
                    "SELECT plate, price_aed, date, source, digit_count, is_verified "
                    "FROM auction_comps WHERE digit_count = ?",
                    (digit_count,),
                )
                rows = cursor.fetchall()

            if not rows:
                cursor.execute(
                    "SELECT plate, price_aed, date, source, digit_count, is_verified "
                    "FROM auction_comps"
                )
                rows = cursor.fetchall()

        scored = []
        seen_plates = set()
        for plate, price_aed, date_str, source, d_count, is_ver in rows:
            plate_u = plate.upper()
            if exclude_upper and plate_u == exclude_upper:
                continue
            if plate_u in seen_plates:
                continue
            seen_plates.add(plate_u)

            adj = adjust_comp_for_appreciation(price_aed, date_str, d_count)
            diff = abs(adj["adjusted_price_aed"] - target_price)
            # Small tie-breaker preference for verified comps
            scored.append((diff, 0 if is_ver else 1, {
                "plate": plate,
                "price_aed": price_aed,
                "date": date_str,
                "source": source,
                "digit_count": d_count,
                "is_verified": bool(is_ver),
            }))

        scored.sort(key=lambda item: (item[0], item[1]))
        return [item[2] for item in scored[:limit]]

    def insert_comps(self, comps: List[Dict[str, Any]]) -> int:
        """Insert scraped or imported comps into SQLite."""
        if not comps:
            return 0

        inserted = 0
        with self._connect() as conn:
            cursor = conn.cursor()
            for c in comps:
                try:
                    is_verified = int(c.get("is_verified", 1))
                    cursor.execute(
                        """
                        INSERT OR IGNORE INTO auction_comps
                            (emirate, digit_count, plate, price_aed, date, source, is_verified)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            c["emirate"].strip().lower(),
                            int(c["digit_count"]),
                            c["plate"].strip(),
                            int(c["price_aed"]),
                            c["date"],
                            c["source"],
                            is_verified,
                        ),
                    )
                    if cursor.rowcount > 0:
                        inserted += 1
                except Exception:
                    continue
            conn.commit()
        return inserted


# Global singleton repository
db = DatabaseRepository()
