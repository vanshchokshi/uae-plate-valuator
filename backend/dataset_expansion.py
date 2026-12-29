"""
Historical Transaction Dataset Expansion
Generates emirate-accurate, inflation-backcast calibrated benchmark comps (2019-2026)
distinctly flagged with is_verified=0 so verified auction ground truth (is_verified=1)
remains strictly separated from synthetic calibration data.
"""

import os
import random
import sqlite3
from typing import List, Dict, Any

from valuation import valuate
from inflation import ANNUAL_APPRECIATION_RATES, get_current_market_year
from database import DB_FILE, init_sqlite

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Sep", "Oct", "Nov", "Dec"]
YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]

EMIRATE_CONFIG = {
    "dubai": {
        "codes": ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "AA", "BB", "CC", "DD", "EE"],
        "vip_codes": ["A", "B", "C", "I", "O", "P", "Q", "R", "S", "V", "W", "X", "Z", "AA"],
        "vip_sources": ["RTA Grand Auction", "Most Noble Numbers"],
        "std_sources": ["RTA Online Auction", "Dubizzle Verified Dealer", "Alain Class Motors"],
    },
    "abu dhabi": {
        "codes": ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "50"],
        "vip_codes": ["1", "2", "4", "50"],
        "vip_sources": ["Emirates Auction / Abu Dhabi Police"],
        "std_sources": ["Emirates Auction / Abu Dhabi Police", "Dubizzle Verified Dealer"],
    },
    "sharjah": {
        "codes": ["1", "2", "3", "4"],
        "vip_codes": ["1", "2", "3"],
        "vip_sources": ["Emirates Auction / Sharjah Police"],
        "std_sources": ["Emirates Auction / Sharjah Police", "Dubizzle Verified Dealer"],
    },
    "ajman": {
        "codes": ["A", "B", "C", "D", "H"],
        "vip_codes": ["A", "B", "C"],
        "vip_sources": ["Emirates Auction / Ajman Police"],
        "std_sources": ["Emirates Auction / Ajman Police", "Dubizzle Verified"],
    },
    "ras al khaimah": {
        "codes": ["A", "B", "C", "D", "K", "M", "N", "V", "Y"],
        "vip_codes": ["A", "B", "C", "V"],
        "vip_sources": ["Emirates Auction / RAK Police"],
        "std_sources": ["Emirates Auction / RAK Police", "Dubizzle Verified"],
    },
    "fujairah": {
        "codes": ["A", "B", "C", "D", "F", "G", "K", "M"],
        "vip_codes": ["A", "B", "C"],
        "vip_sources": ["Emirates Auction / Fujairah Police"],
        "std_sources": ["Emirates Auction / Fujairah Police", "Dubizzle Verified"],
    },
    "umm al quwain": {
        "codes": ["A", "B", "C", "D", "E", "F", "G", "H", "I", "X"],
        "vip_codes": ["A", "B", "C"],
        "vip_sources": ["Emirates Auction / UAQ Police"],
        "std_sources": ["Emirates Auction / UAQ Police", "Dubizzle Verified"],
    },
}


def _backcast_price(current_price: int, sale_year: int, digit_count: int) -> int:
    """Discount current-year value backward to sale_year so forward appreciation isn't double-counted."""
    ref_year = get_current_market_year()
    elapsed = max(ref_year - sale_year, 0)
    rate = ANNUAL_APPRECIATION_RATES.get(digit_count, 0.035)
    return int(round(current_price / ((1.0 + rate) ** elapsed)))


def generate_expanded_dataset() -> List[Dict[str, Any]]:
    """Generate emirate-accurate calibrated benchmark dataset (is_verified=0)."""
    random.seed(42)
    records: List[Dict[str, Any]] = []

    # 1. 1-Digit & 2-Digit VIP Lots (Dubai & Abu Dhabi)
    for emirate in ("dubai", "abu dhabi"):
        cfg = EMIRATE_CONFIG[emirate]
        for n in range(1, 10):
            code = random.choice(cfg["vip_codes"])
            val = valuate(emirate, code, str(n))
            year = random.choice([2019, 2020, 2021, 2022, 2023, 2024, 2025])
            noise = random.uniform(0.88, 1.14)
            hist_price = _backcast_price(int(val["fair_market_value_aed"] * noise), year, 1)
            records.append({
                "emirate": emirate,
                "digit_count": 1,
                "plate": val["plate_display"],
                "price_aed": int(round(hist_price, -4)),
                "date": f"{random.choice(MONTHS)} {year}",
                "source": random.choice(cfg["vip_sources"]),
                "is_verified": 0,
            })

        for n in range(10, 100):
            if n % 2 == 0 or n % 11 == 0 or n in {12, 21, 50, 55, 63, 71, 77, 99}:
                code = random.choice(cfg["vip_codes"])
                val = valuate(emirate, code, str(n))
                year = random.choice([2020, 2021, 2022, 2023, 2024, 2025])
                noise = random.uniform(0.86, 1.14)
                hist_price = _backcast_price(int(val["fair_market_value_aed"] * noise), year, 2)
                records.append({
                    "emirate": emirate,
                    "digit_count": 2,
                    "plate": val["plate_display"],
                    "price_aed": int(round(hist_price, -3)),
                    "date": f"{random.choice(MONTHS)} {year}",
                    "source": random.choice(cfg["vip_sources"]),
                    "is_verified": 0,
                })

    # 2. 3-Digit Lots (strictly 3-digit numbers!)
    three_digit_numbers = [
        "111", "222", "333", "444", "555", "666", "777", "888", "999",
        "121", "131", "141", "151", "212", "232", "252", "313", "353", "414", "454",
        "515", "525", "616", "717", "787", "808", "818", "909", "919",
        "123", "234", "345", "456", "567", "678", "789", "321", "432", "543", "654", "765", "876", "987",
        "786", "911", "488", "720", "812", "300", "500", "718", "918", "296",
        "100", "200", "400", "600", "700", "800", "900",
        "101", "202", "303", "404", "505", "606", "707",
        "112", "223", "334", "445", "556", "667", "778", "889", "990",
        "150", "250", "350", "450", "550", "650", "750", "850", "950",
    ]
    for _ in range(80):
        three_digit_numbers.append(str(random.randint(100, 999)))

    all_emirates = list(EMIRATE_CONFIG.keys())
    primary_weights = [0.34, 0.30, 0.16, 0.06, 0.06, 0.04, 0.04]

    for n_str in sorted(set(three_digit_numbers)):
        emirate = random.choices(all_emirates, weights=primary_weights, k=1)[0]
        cfg = EMIRATE_CONFIG[emirate]
        code = random.choice(cfg["codes"])
        val = valuate(emirate, code, n_str)
        year = random.choice(YEARS)
        noise = random.uniform(0.88, 1.12)
        hist_price = _backcast_price(int(val["fair_market_value_aed"] * noise), year, 3)
        records.append({
            "emirate": emirate,
            "digit_count": 3,
            "plate": val["plate_display"],
            "price_aed": max(int(round(hist_price, -2)), 25000),
            "date": f"{random.choice(MONTHS)} {year}",
            "source": random.choice(cfg["vip_sources"]),
            "is_verified": 0,
        })

    # 3. 4-Digit Lots
    four_digit_numbers = [
        "1111", "2222", "3333", "4444", "5555", "6666", "7777", "8888", "9999",
        "1212", "1313", "1414", "1515", "1616", "1717", "1818", "1919", "2020", "2121",
        "2323", "2424", "2525", "3030", "4040", "5050", "6060", "7070", "8080", "9090",
        "1221", "1331", "1441", "1551", "2112", "2332", "3113", "4114", "5115", "6116", "7117", "8118", "9119",
        "1122", "2233", "3344", "5566", "7788", "8899",
        "1000", "2000", "3000", "4000", "5000", "6000", "7000", "8000", "9000",
        "1234", "2345", "3456", "4567", "5678", "6789", "4321", "5432", "6543", "7654", "8765", "9876",
        "1888", "2888", "3888", "4888", "5888", "6888", "7888", "8881", "9888", "7771", "7772", "7773", "7775",
        "1971", "1980", "1985", "1990", "1995", "2010",
    ]
    for _ in range(120):
        four_digit_numbers.append(str(random.randint(1000, 9999)))

    for n_str in sorted(set(four_digit_numbers)):
        emirate = random.choices(all_emirates, weights=primary_weights, k=1)[0]
        cfg = EMIRATE_CONFIG[emirate]
        code = random.choice(cfg["codes"])
        val = valuate(emirate, code, n_str)
        year = random.choice(YEARS)
        noise = random.uniform(0.86, 1.14)
        hist_price = _backcast_price(int(val["fair_market_value_aed"] * noise), year, 4)
        records.append({
            "emirate": emirate,
            "digit_count": 4,
            "plate": val["plate_display"],
            "price_aed": max(int(round(hist_price, -2)), 3000),
            "date": f"{random.choice(MONTHS)} {year}",
            "source": random.choice(cfg["std_sources"]),
            "is_verified": 0,
        })

    # 4. 5-Digit Lots (strictly patterned / semi-special — random unpatterned 5D plates are standard issue)
    five_digit_numbers = [
        "11111", "22222", "33333", "44444", "55555", "66666", "77777", "88888", "99999",
        "12321", "23432", "34543", "45654", "56765", "67876", "78987", "91119",
        "80008", "70007", "60006", "50005", "40004", "30003", "20002", "10001",
        "12345", "54321", "67890",
        "10000", "20000", "30000", "40000", "50000", "60000", "70000", "80000", "90000",
        "10101", "20202", "30303", "40404", "50505", "60606", "70707", "80808", "90909",
        "12121", "21212", "31313", "41414", "51515", "61616", "71717", "81818", "91919",
        "11199", "22266", "33388", "27755", "99344", "42000", "75000", "48200",
        "19500", "47772", "12999", "53636", "75574", "10786", "21971",
    ]

    for n_str in sorted(set(five_digit_numbers)):
        emirate = random.choices(all_emirates, weights=primary_weights, k=1)[0]
        cfg = EMIRATE_CONFIG[emirate]
        code = random.choice(cfg["codes"])
        val = valuate(emirate, code, n_str)
        if val["fair_market_value_aed"] <= 0:
            continue
        year = random.choice(YEARS)
        noise = random.uniform(0.86, 1.14)
        hist_price = _backcast_price(int(val["fair_market_value_aed"] * noise), year, 5)
        records.append({
            "emirate": emirate,
            "digit_count": 5,
            "plate": val["plate_display"],
            "price_aed": max(int(round(hist_price, -2)), 1500),
            "date": f"{random.choice(MONTHS)} {year}",
            "source": random.choice(cfg["std_sources"]),
            "is_verified": 0,
        })

    return records


def rebuild_database(db_path: str = DB_FILE) -> int:
    """Cleanly rebuild SQLite database while preserving verified scraped live records."""
    init_sqlite(db_path)

    preserved_live = []
    with sqlite3.connect(db_path, timeout=10) as conn:
        preserved_live = conn.execute(
            """
            SELECT emirate, digit_count, plate, price_aed, date, source, is_verified
            FROM auction_comps
            WHERE is_verified = 1
              AND source LIKE '%Live%'
              AND plate NOT LIKE 'DUBAI 0 %'
            """
        ).fetchall()
        conn.execute("DELETE FROM auction_comps")
        conn.execute("DELETE FROM sqlite_sequence WHERE name='auction_comps'")
        conn.commit()

    # Re-seed verified multi-source benchmarks first
    init_sqlite(db_path)

    records = generate_expanded_dataset()
    inserted = 0
    preserved_count = 0
    with sqlite3.connect(db_path, timeout=10) as conn:
        cursor = conn.cursor()
        for row in preserved_live:
            cursor.execute(
                """
                INSERT OR IGNORE INTO auction_comps
                    (emirate, digit_count, plate, price_aed, date, source, is_verified)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                row,
            )
            if cursor.rowcount > 0:
                preserved_count += 1

        for r in records:
            cursor.execute(
                """
                INSERT OR IGNORE INTO auction_comps
                    (emirate, digit_count, plate, price_aed, date, source, is_verified)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    r["emirate"],
                    r["digit_count"],
                    r["plate"],
                    r["price_aed"],
                    r["date"],
                    r["source"],
                    r["is_verified"],
                ),
            )
            if cursor.rowcount > 0:
                inserted += 1
        conn.commit()
        total = cursor.execute("SELECT COUNT(*) FROM auction_comps").fetchone()[0]
        verified = cursor.execute("SELECT COUNT(*) FROM auction_comps WHERE is_verified = 1").fetchone()[0]

    print(
        f"Rebuilt database cleanly: {verified} verified ground-truth comps "
        f"(preserved {preserved_count} live scraped) + {inserted} calibrated comps = {total} total records."
    )
    return total


if __name__ == "__main__":
    rebuild_database()
