"""
Market Appreciation & Inflation Indexing Engine for UAE License Plates
Calculates compound capital appreciation on historical auction comps up to the current market year.
"""

import re
from datetime import datetime
from typing import Dict, Any, Optional


def get_current_market_year() -> int:
    """Return the current calendar year for dynamic inflation indexing."""
    return datetime.now().year


# Dynamic current year constant (kept for backwards compatibility)
CURRENT_MARKET_YEAR = get_current_market_year()

# Annualized appreciation rates based on historical RTA and Emirates Auction repeat sales
ANNUAL_APPRECIATION_RATES = {
    1: 0.085,  # 1-digit plates: +8.5% CAGR (Ultra-exclusive capital concentration)
    2: 0.080,  # 2-digit plates: +8.0% CAGR
    3: 0.060,  # 3-digit plates: +6.0% CAGR
    4: 0.045,  # 4-digit plates: +4.5% CAGR (pattern-weighted)
    5: 0.030,  # 5-digit plates: +3.0% CAGR (baseline inflation tracking)
}


def parse_year_from_date(date_str: str) -> Optional[int]:
    """Extract 4-digit year from date string (e.g. 'Apr 2021', '2023', 'May 2022')."""
    if not date_str:
        return None
    match = re.search(r"\b(20\d{2})\b", date_str)
    if match:
        return int(match.group(1))
    return None


def adjust_comp_for_appreciation(
    price_aed: int,
    date_str: str,
    digit_count: int,
    reference_year: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Adjust historical transaction price to current market values using compound appreciation.
    """
    target_year = reference_year if reference_year is not None else get_current_market_year()
    sale_year = parse_year_from_date(date_str)

    if not sale_year or sale_year >= target_year:
        return {
            "original_price_aed": price_aed,
            "adjusted_price_aed": price_aed,
            "appreciation_pct": 0.0,
            "elapsed_years": 0,
            "sale_year": sale_year or target_year,
        }

    elapsed_years = target_year - sale_year
    rate = ANNUAL_APPRECIATION_RATES.get(digit_count, 0.035)

    # Compound annual growth calculation: Price * (1 + r)^t
    multiplier = (1.0 + rate) ** elapsed_years
    adjusted_price = int(round(price_aed * multiplier))
    appreciation_pct = round((multiplier - 1.0) * 100, 1)

    return {
        "original_price_aed": price_aed,
        "adjusted_price_aed": adjusted_price,
        "appreciation_pct": appreciation_pct,
        "elapsed_years": elapsed_years,
        "sale_year": sale_year,
    }
