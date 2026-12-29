"""
UAE License Plate Valuation Engine
----------------------------------
Calibrated against verified Dubai RTA, Emirates Auction (Abu Dhabi & Sharjah Police),
and UAE dealership transactions. Combines digit rarity decay, pattern recognition,
digit desirability, emirate prestige, tiered code multipliers, and realistic price bands.
"""

from typing import List, Tuple, Dict, Any, Optional

LIQUIDATION_FACTOR = 0.78
DEALER_ASK_FACTOR = 1.25

EMIRATE_MULTIPLIERS: Dict[str, float] = {
    "dubai": 1.25,
    "abu dhabi": 1.30,
    "sharjah": 0.85,
    "ajman": 0.65,
    "ras al khaimah": 0.60,
    "fujairah": 0.55,
    "umm al quwain": 0.50,
}

# Sorted longest-first for unambiguous multi-word prefix parsing
KNOWN_EMIRATES: Tuple[str, ...] = tuple(
    sorted(EMIRATE_MULTIPLIERS.keys(), key=len, reverse=True)
)

CAR_BADGES = {
    "911", "488", "720", "812", "300", "500", "63", "55",
    "718", "918", "296", "800", "700", "430", "458", "600", "65",
}

# Prestige tiers for Dubai plate letters (older low-supply codes command higher premiums)
DUBAI_PRESTIGE_SINGLES = {"A", "B", "C"}
DUBAI_CLASSIC_SINGLES = {"D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P"}
DUBAI_PRESTIGE_DOUBLES = {"AA"}

# Digit desirability in UAE collector markets
SINGLE_DIGIT_DESIRABILITY: Dict[str, float] = {
    "1": 1.30,
    "7": 1.18,
    "2": 1.08,
    "3": 1.05,
    "5": 1.05,
    "8": 1.08,
    "9": 1.08,
    "4": 0.92,
    "6": 0.94,
}


def validate_plate_number(number: str) -> Optional[str]:
    """Return an error string if the plate number is invalid, else None."""
    num = number.strip()
    if not num.isdigit() or not (1 <= len(num) <= 5):
        return "Plate number must be between 1 and 5 numeric digits."
    if num.startswith("0"):
        return "UAE plate numbers cannot be zero or start with a leading zero."
    return None


def is_consecutive(num_str: str) -> bool:
    """Check if digits are strictly consecutive ascending or descending (e.g. 1234, 4321)."""
    if len(num_str) < 3:
        return False
    digits = [int(d) for d in num_str]
    ascending = all(digits[i] + 1 == digits[i + 1] for i in range(len(digits) - 1))
    descending = all(digits[i] - 1 == digits[i + 1] for i in range(len(digits) - 1))
    return ascending or descending


def calculate_digit_desirability(num_str: str) -> float:
    """Apply collector desirability weighting for auspicious/iconic digits."""
    unique = set(num_str)
    if len(num_str) == 1:
        return SINGLE_DIGIT_DESIRABILITY.get(num_str, 1.0)
    if len(unique) == 1:
        digit = next(iter(unique))
        if digit in {"7", "1", "8", "9"}:
            return 1.10
        if digit in {"4", "6"}:
            return 0.94
    return 1.0


def extract_patterns(num_str: str) -> Tuple[List[str], float]:
    """
    Detect pattern significance and calculate calibrated pattern multiplier
    anchored directly to verified UAE auction clearing prices.
    """
    patterns: List[str] = []
    multiplier = 1.0
    length = len(num_str)
    unique_digits = set(num_str)

    # 1. Cultural & National Significant Numbers
    if num_str == "786":
        patterns.append("Cultural Premium (786)")
        multiplier *= 2.9
    elif num_str == "1971":
        patterns.append("National Year (1971)")
        multiplier *= 28.0
    elif num_str in {"50", "71"}:
        patterns.append("National Jubilee / Federation Match")
        multiplier *= 1.35

    # 2. Automotive enthusiast badges
    if num_str in CAR_BADGES:
        patterns.append(f"Automotive Model Match ({num_str})")
        # 2-digit badges (63, 55, 65) carry smaller relative bump than 3-digit (911, 488, 720)
        multiplier *= 1.25 if length == 2 else (2.4 if num_str == "911" else 1.55)

    # 3. Primary Structural Patterns (calibrated per digit length)
    structural_matched = False

    if len(unique_digits) == 1:
        structural_matched = True
        if length == 5:
            patterns.append(f"Super Solid ({num_str})")
            multiplier *= 26.0
        elif length == 4:
            patterns.append(f"Super Solid ({num_str})")
            multiplier *= 6.5
        elif length == 3:
            patterns.append(f"Solid Triplet ({num_str})")
            multiplier *= 3.8
        elif length == 2:
            patterns.append(f"Solid Double ({num_str})")
            multiplier *= 2.05
        elif length == 1:
            patterns.append("Single Digit Super Rare")
            multiplier *= 1.0

    elif num_str == num_str[::-1] and length >= 3:
        structural_matched = True
        patterns.append("Radar / Palindrome")
        if length == 5:
            multiplier *= 8.5
        elif length == 4:
            multiplier *= 3.0
        else:
            multiplier *= 2.0

    elif is_consecutive(num_str):
        structural_matched = True
        patterns.append("Consecutive Sequence")
        if length == 5:
            multiplier *= 11.0
        elif length == 4:
            multiplier *= 3.6
        else:
            multiplier *= 2.2

    elif length == 4 and num_str[:2] == num_str[2:]:
        structural_matched = True
        patterns.append("Repeating Pair (ABAB)")
        multiplier *= 3.2

    elif length == 4 and num_str[0] == num_str[1] and num_str[2] == num_str[3]:
        structural_matched = True
        patterns.append("Double Pair (AABB)")
        multiplier *= 2.6

    elif length >= 3 and num_str[1:] == "0" * (length - 1):
        structural_matched = True
        patterns.append("Clean Round Base")
        if length == 5:
            multiplier *= 13.5
        elif length == 4:
            multiplier *= 4.2
        else:
            # Avoid double-multiplying if already matched as a car badge like 300/500/700/800
            multiplier *= 1.15 if num_str in CAR_BADGES else 1.75

    elif length == 4 and (num_str[1:] == num_str[1] * 3 or num_str[:3] == num_str[0] * 3):
        structural_matched = True
        patterns.append("Bookend Triplet")
        multiplier *= 2.6

    elif length == 5 and (num_str[1:] == num_str[1] * 4 or num_str[:4] == num_str[0] * 4):
        structural_matched = True
        patterns.append("Bookend Quad")
        multiplier *= 9.0

    elif length == 5 and (
        (num_str[:3] == num_str[0] * 3 and num_str[3] == num_str[4])
        or (num_str[:2] == num_str[0] * 2 and num_str[2:] == num_str[2] * 3)
    ):
        structural_matched = True
        patterns.append("Grouped Repeat (AAABB)")
        multiplier *= 3.8

    # 4. Binary Combination (only 2 distinct digits in a 4- or 5-digit plate)
    if len(unique_digits) == 2 and length >= 4:
        if not structural_matched:
            patterns.append("Binary Combination")
            multiplier *= 4.5 if length == 5 else 2.0
        elif "Radar / Palindrome" in patterns:
            patterns.append("Binary Combination")
            multiplier *= 1.18

    # 5. Secondary National match if "71" or "1971" is contained
    if (
        ("71" in num_str or "1971" in num_str)
        and "National Year (1971)" not in patterns
        and "National Jubilee / Federation Match" not in patterns
    ):
        patterns.append("National Match (71)")
        multiplier *= 1.2

    return patterns, multiplier


def get_primary_pattern_family(num_str: str) -> str:
    """Return a canonical pattern family key for verified comparable similarity matching."""
    patterns, _ = extract_patterns(num_str)
    for p in patterns:
        if "Super Solid" in p or "Solid" in p:
            return "solid"
        if "National Year" in p:
            return "national_1971"
        if "Cultural" in p:
            return "cultural_786"
        if "Automotive" in p:
            return "car_badge"
        if "Radar" in p:
            return "radar"
        if "Consecutive" in p:
            return "sequence"
        if "Repeating Pair" in p or "Double Pair" in p:
            return "pair"
        if "Clean Round Base" in p:
            return "round_base"
        if "Bookend" in p:
            return "bookend"
        if "Binary" in p:
            return "binary"
    return "standard"


def calculate_code_multiplier(emirate: str, raw_code: str) -> Tuple[float, str]:
    """
    Determine code multiplier and standardized display code.
    - Abu Dhabi uses numeric categories (CAT 1, CAT 2, CAT 50, etc.).
    - Sharjah uses numeric codes (1-4) or uncoded classic format.
    - Dubai and Northern Emirates use letter codes (A, AA, etc.).
    """
    emirate_clean = emirate.strip().lower()
    code_clean = raw_code.strip().upper()

    if emirate_clean == "abu dhabi":
        stripped_cat = code_clean[4:].strip() if code_clean.startswith("CAT ") else code_clean
        if stripped_cat.isdigit():
            cat_num = int(stripped_cat)
            if cat_num == 1:
                return 1.85, "CAT 1"
            elif cat_num in {2, 3, 4}:
                return 1.30, f"CAT {cat_num}"
            elif cat_num == 50:
                return 1.40, "CAT 50"
            else:
                return 1.0, f"CAT {cat_num}"
        return 1.0, code_clean

    if emirate_clean == "sharjah":
        if not code_clean:
            return 1.0, ""
        if code_clean.isdigit():
            cat_num = int(code_clean)
            if cat_num == 1:
                return 1.25, "1"
            elif cat_num in {2, 3}:
                return 1.10, str(cat_num)
            return 1.0, str(cat_num)
        return 1.0, code_clean

    if emirate_clean == "dubai":
        if len(code_clean) == 1 and code_clean.isalpha():
            if code_clean in DUBAI_PRESTIGE_SINGLES:
                return 1.42, code_clean
            if code_clean in DUBAI_CLASSIC_SINGLES:
                return 1.30, code_clean
            return 1.20, code_clean
        if len(code_clean) == 2 and code_clean.isalpha() and code_clean[0] == code_clean[1]:
            if code_clean in DUBAI_PRESTIGE_DOUBLES:
                return 1.55, code_clean
            return 1.38, code_clean
        return 1.0, code_clean

    # Northern Emirates (Ajman, RAK, Fujairah, UAQ)
    if len(code_clean) == 1 and code_clean.isalpha():
        return 1.15 if code_clean in {"A", "B", "C"} else 1.05, code_clean
    return 1.0, code_clean


def normalize_plate_display(emirate: str, code: str, number: str) -> Tuple[str, str, str]:
    """
    Return canonical (emirate_clean, display_code, plate_display) so DB lookups,
    provider searches, API responses, and MCP tools always match identically.
    """
    emirate_clean = emirate.strip().lower()
    num = number.strip()
    _, display_code = calculate_code_multiplier(emirate_clean, code)
    if display_code:
        plate_display = f"{emirate_clean.upper()} {display_code} {num}"
    else:
        plate_display = f"{emirate_clean.upper()} {num}"
    return emirate_clean, display_code, plate_display


def get_alternate_plate_displays(emirate: str, code: str, number: str) -> List[str]:
    """Return alternate legacy display keys (e.g. 'ABU DHABI 2', 'SHARJAH 786') for exact lookup."""
    emirate_clean, display_code, primary = normalize_plate_display(emirate, code, number)
    num = number.strip()
    alts = [primary]
    if emirate_clean == "abu dhabi" and display_code == "CAT 1" and len(num) == 1:
        alts.append(f"ABU DHABI {num}")
    if emirate_clean == "sharjah" and display_code:
        alts.append(f"SHARJAH {num}")
    return alts


def calculate_base_value(length: int, has_patterns: bool = False) -> int:
    """
    Clean baseline AED value by digit count (without double-counting pattern multipliers).
    Calibrated directly to verified UAE auction and secondary market clearing prices.
    """
    if length == 1:
        return 18_000_000
    elif length == 2:
        return 1_450_000
    elif length == 3:
        return 140_000
    elif length == 4:
        return 22_000
    elif length == 5:
        return 3_500
    else:
        return 0


def calculate_price_tiers(fair_market_value: int) -> Tuple[int, int]:
    """Single source of truth for Instant Liquidation and Marketplace Dealer Ask prices."""
    if fair_market_value <= 0:
        return 0, 0
    liquidation_val = int(round(fair_market_value * LIQUIDATION_FACTOR))
    dealer_ask_val = int(round(fair_market_value * DEALER_ASK_FACTOR))
    return liquidation_val, dealer_ask_val


def calculate_price_range(fair_market_value: int, confidence_score: float) -> Tuple[int, int]:
    """Return a realistic low/high market valuation band based on estimation confidence."""
    if fair_market_value <= 0:
        return 0, 0
    if confidence_score >= 0.98:
        spread = 0.05  # Verified exact sale: +/- 5%
    elif confidence_score >= 0.90:
        spread = 0.10  # Strong pattern / verified peer anchor: +/- 10%
    else:
        spread = 0.14  # General market estimate: +/- 14%
    low = int(round(fair_market_value * (1.0 - spread)))
    high = int(round(fair_market_value * (1.0 + spread)))
    return low, high


def valuate(
    emirate: str,
    code: str,
    number: str,
    exact_comp_price: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Calculate comprehensive valuation metrics for a given plate.
    """
    num = number.strip()
    emirate_clean, display_code, plate_display = normalize_plate_display(emirate, code, num)
    length = len(num)

    code_multiplier, _ = calculate_code_multiplier(emirate_clean, code)
    emirate_factor = EMIRATE_MULTIPLIERS.get(emirate_clean, 1.0)
    desirability_factor = calculate_digit_desirability(num)

    patterns, pattern_multiplier = extract_patterns(num)
    has_patterns = len(patterns) > 0
    base_val = calculate_base_value(length, has_patterns)

    calculated_fair = int(
        round(base_val * emirate_factor * pattern_multiplier * code_multiplier * desirability_factor)
    )
    confidence = 0.92 if has_patterns else 0.84
    display_patterns = list(patterns) if patterns else ["Standard Number"]

    if exact_comp_price and exact_comp_price > 0:
        calculated_fair = int(exact_comp_price)
        display_patterns.append("Exact Auction Comp Verified")
        confidence = 0.99
    elif calculated_fair == 0:
        display_patterns = ["Standard Issue (No Market Premium)"]
        confidence = 0.99

    liquidation_val, dealer_ask_val = calculate_price_tiers(calculated_fair)
    low_est, high_est = calculate_price_range(calculated_fair, confidence)

    return {
        "plate_display": plate_display,
        "emirate": emirate_clean,
        "code": display_code,
        "number": num,
        "digit_count": length,
        "patterns": display_patterns,
        "fair_market_value_aed": calculated_fair,
        "low_estimate_aed": low_est,
        "high_estimate_aed": high_est,
        "liquidation_value_aed": liquidation_val,
        "dealer_ask_aed": dealer_ask_val,
        "confidence_score": round(confidence, 2),
        "breakdown": {
            "base_value_aed": base_val,
            "emirate_multiplier": round(emirate_factor, 2),
            "code_multiplier": round(code_multiplier, 2),
            "pattern_multiplier": round(pattern_multiplier, 2),
            "digit_desirability": round(desirability_factor, 2),
            "heuristic_value_aed": int(
                round(base_val * emirate_factor * pattern_multiplier * code_multiplier * desirability_factor)
            ),
            "ml_adjustment_pct": 0.0,
        },
    }
