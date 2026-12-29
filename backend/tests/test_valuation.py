import pytest
from valuation import (
    valuate,
    extract_patterns,
    calculate_code_multiplier,
    calculate_digit_desirability,
    normalize_plate_display,
    validate_plate_number,
)
from inflation import adjust_comp_for_appreciation
from ml_engine import PlateMLEngine, ml_engine, extract_ml_features


def test_single_digit_base_and_desirability():
    res_1 = valuate("dubai", "A", "1")
    res_6 = valuate("dubai", "A", "6")
    assert res_1["digit_count"] == 1
    assert res_1["fair_market_value_aed"] > res_6["fair_market_value_aed"]
    assert res_1["liquidation_value_aed"] < res_1["fair_market_value_aed"]
    assert res_1["dealer_ask_aed"] > res_1["fair_market_value_aed"]


def test_validate_plate_number():
    assert validate_plate_number("786") is None
    assert validate_plate_number("007") is not None
    assert validate_plate_number("0") is not None
    assert validate_plate_number("123456") is not None
    assert validate_plate_number("ABC") is not None


def test_palindrome_radar_and_binary_cooccurrence():
    patterns, mult = extract_patterns("10001")
    assert "Radar / Palindrome" in patterns
    assert "Binary Combination" in patterns
    assert mult > 3.0


def test_double_pair_and_bookend_quad():
    p_aabb, m_aabb = extract_patterns("1122")
    assert "Double Pair (AABB)" in p_aabb
    assert m_aabb >= 2.4

    p_quad, m_quad = extract_patterns("18888")
    assert "Bookend Quad" in p_quad
    assert m_quad >= 5.0


def test_cultural_and_national_patterns():
    p786, m786 = extract_patterns("786")
    assert "Cultural Premium (786)" in p786
    assert m786 >= 2.5

    p1971, m1971 = extract_patterns("1971")
    assert "National Year (1971)" in p1971
    assert m1971 >= 20.0

    p71, _ = extract_patterns("1710")
    assert "National Match (71)" in p71


def test_super_solid_and_automotive_badges():
    p_solid, m_solid = extract_patterns("77777")
    assert any("Super Solid" in p for p in p_solid)
    assert m_solid >= 20.0

    p_911, _ = extract_patterns("911")
    assert any("Automotive Model Match" in p for p in p_911)

    p_abab, _ = extract_patterns("1212")
    assert "Repeating Pair (ABAB)" in p_abab


def test_tiered_code_multipliers():
    mult_a, code_a = calculate_code_multiplier("dubai", "A")
    mult_m, _ = calculate_code_multiplier("dubai", "M")
    mult_z, _ = calculate_code_multiplier("dubai", "Z")
    assert code_a == "A"
    assert mult_a > mult_m > mult_z

    mult_aa, code_aa = calculate_code_multiplier("dubai", "AA")
    mult_cc, _ = calculate_code_multiplier("dubai", "CC")
    assert code_aa == "AA"
    assert mult_aa > mult_cc

    mult_cat1, code_cat1 = calculate_code_multiplier("abu dhabi", "1")
    mult_cat1_prefixed, code_cat1_prefixed = calculate_code_multiplier("abu dhabi", "CAT 1")
    assert mult_cat1 == 1.70
    assert code_cat1 == "CAT 1"
    assert mult_cat1_prefixed == 1.70
    assert code_cat1_prefixed == "CAT 1"

    mult_cat11, _ = calculate_code_multiplier("abu dhabi", "11")
    assert mult_cat1 > mult_cat11


def test_normalize_plate_display():
    assert normalize_plate_display("Abu Dhabi", "1", "77") == ("abu dhabi", "CAT 1", "ABU DHABI CAT 1 77")
    assert normalize_plate_display("Sharjah", "", "786") == ("sharjah", "", "SHARJAH 786")
    assert normalize_plate_display("Sharjah", "3", "555") == ("sharjah", "3", "SHARJAH 3 555")
    assert normalize_plate_display("Ras Al Khaimah", "v", "999") == ("ras al khaimah", "V", "RAS AL KHAIMAH V 999")


def test_exact_comp_precedence():
    result = valuate("dubai", "P", "7", exact_comp_price=55_000_000)
    assert result["fair_market_value_aed"] == 55_000_000
    assert "Exact Auction Comp Verified" in result["patterns"]
    assert result["confidence_score"] == 0.99


def test_inflation_appreciation_adjustment_deterministic():
    adj = adjust_comp_for_appreciation(
        price_aed=1_000_000,
        date_str="Apr 2021",
        digit_count=2,
        reference_year=2026,
    )
    assert adj["sale_year"] == 2021
    assert adj["elapsed_years"] == 5
    assert adj["adjusted_price_aed"] > 1_000_000
    assert adj["appreciation_pct"] > 30.0


def test_ml_engine_features_parsing_and_persistence():
    # National Match (71) feature (index 10) must be active
    feats_71 = extract_ml_features("dubai", "A", "1710", 50_000)
    assert len(feats_71) == 16
    assert feats_71[10] == 1.0

    # Multi-word emirates parse cleanly
    assert PlateMLEngine._parse_plate_parts("RAS AL KHAIMAH V 999") == ("ras al khaimah", "V", "999")
    assert PlateMLEngine._parse_plate_parts("UMM AL QUWAIN A 1234") == ("umm al quwain", "A", "1234")
    assert PlateMLEngine._parse_plate_parts("ABU DHABI CAT 1 77") == ("abu dhabi", "CAT 1", "77")
    assert PlateMLEngine._parse_plate_parts("SHARJAH 786") == ("sharjah", "", "786")

    # Reloaded model bundle preserves honest CV metrics
    reloaded = PlateMLEngine()
    assert reloaded.is_trained is True
    assert reloaded.r2_score > 0.0
    assert reloaded.mape > 0.0

    pred = ml_engine.predict_valuation("dubai", "AA", "777", 1_000_000)
    assert pred["ml_adjusted_price"] > 0
    assert pred["ml_confidence_r2"] == ml_engine.r2_score


def test_standard_issue_five_digit_plates():
    for emirate, code, num in [
        ("dubai", "K", "48291"),
        ("dubai", "G", "63915"),
        ("dubai", "J", "48271"),  # Contains '71' but is still an ordinary 5-digit plate
        ("abu dhabi", "7", "84273"),
        ("sharjah", "2", "45821"),
        ("ajman", "A", "73918"),
    ]:
        res = valuate(emirate, code, num)
        assert res["is_standard_issue"] is True
        assert res["market_tier"] == "standard_issue"
        assert res["fair_market_value_aed"] == 0
        assert res["liquidation_value_aed"] == 0
        assert res["dealer_ask_aed"] == 0
        assert res["registration_fee_note"] is not None


def test_vintage_code_five_digit_plates():
    res_a = valuate("dubai", "A", "48291")
    assert res_a["is_standard_issue"] is False
    assert res_a["market_tier"] == "code_premium"
    assert res_a["fair_market_value_aed"] == 1_800

    res_aa = valuate("dubai", "AA", "48291")
    assert res_aa["is_standard_issue"] is False
    assert res_aa["market_tier"] == "code_premium"
    assert res_aa["fair_market_value_aed"] == 2_500

    res_ad1 = valuate("abu dhabi", "1", "48291")
    assert res_ad1["is_standard_issue"] is False
    assert res_ad1["market_tier"] == "code_premium"
    assert res_ad1["fair_market_value_aed"] == 2_500


def test_semi_special_five_digit_patterns():
    for num in ["48200", "27755", "47772", "42000", "22266", "10786"]:
        res = valuate("dubai", "M", num)
        assert res["is_standard_issue"] is False
        assert 2_000 <= res["fair_market_value_aed"] <= 35_000
