import json
import pytest
from fastapi.testclient import TestClient

import main
import live_lookup

client = TestClient(main.app)


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["database"] == "sqlite"
    assert data["comps_in_db"] > 0
    assert data["verified_comps_in_db"] > 0
    assert data["ml_engine_trained"] is True
    assert data["ml_r2_score"] > 0.0
    assert "ml_mape" in data

    # Ensure HEAD requests (used by UptimeRobot) return 200 OK instead of 405
    head_resp = client.head("/health")
    assert head_resp.status_code == 200


def test_sources_endpoint():
    response = client.get("/v1/sources")
    assert response.status_code == 200
    data = response.json()
    assert "active_providers" in data
    assert len(data["active_providers"]) >= 3
    assert "database_breakdown" in data
    assert data["verified_comps"] > 0


def test_get_comps_and_filters():
    response = client.get("/comps")
    assert response.status_code == 200
    data = response.json()
    assert len(data["data"]) > 0
    assert "adjusted_price_aed" in data["data"][0]
    assert "is_verified" in data["data"][0]

    # Filter by digit count & verified_only
    res_filtered = client.get("/v1/comps?emirate=dubai&digit_count=3&verified_only=true")
    assert res_filtered.status_code == 200
    items = res_filtered.json()["data"]
    assert len(items) > 0
    assert all(c["digit_count"] == 3 and c["is_verified"] is True for c in items)

    # Substring search filter
    res_search = client.get("/v1/comps?emirate=dubai&search=1971")
    assert res_search.status_code == 200
    assert any("1971" in c["plate"] for c in res_search.json()["data"])


def test_evaluate_post_ml_tuned():
    payload = {
        "emirate": "Dubai",
        "code": "AA",
        "number": "333",
    }
    response = client.post("/v1/evaluate", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["plate_display"] == "DUBAI AA 333"
    assert data["digit_count"] == 3
    assert data["fair_market_value_aed"] > 0
    assert data["low_estimate_aed"] < data["fair_market_value_aed"] < data["high_estimate_aed"]
    assert data["liquidation_value_aed"] == int(round(data["fair_market_value_aed"] * 0.78))
    assert data["dealer_ask_aed"] == int(round(data["fair_market_value_aed"] * 1.25))
    assert len(data["comps"]) > 0
    assert data["ml_enhanced"] is True
    assert "breakdown" in data
    assert data["breakdown"]["base_value_aed"] > 0
    assert "adjusted_price_aed" in data["comps"][0]


def test_exact_match_abu_dhabi_normalized():
    """Passing raw numeric code '1' for Abu Dhabi must match 'ABU DHABI CAT 1 77' ground truth."""
    response = client.post(
        "/v1/evaluate",
        json={"emirate": "Abu Dhabi", "code": "1", "number": "77"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["plate_display"] == "ABU DHABI CAT 1 77"
    assert data["matched_verified"] is True
    assert data["matched_source"] is not None
    assert data["ml_enhanced"] is False
    assert data["confidence_score"] == 0.99
    # Nearest comps must exclude the plate itself
    assert all(c["plate"].upper() != "ABU DHABI CAT 1 77" for c in data["comps"])


def test_exact_match_sharjah_uncoded_and_numeric():
    # Uncoded verified Sharjah benchmark
    res_uncoded = client.post(
        "/v1/evaluate",
        json={"emirate": "Sharjah", "code": "", "number": "786"},
    )
    assert res_uncoded.status_code == 200
    d1 = res_uncoded.json()
    assert d1["plate_display"] == "SHARJAH 786"
    assert d1["matched_verified"] is True

    # Numeric Sharjah code
    res_coded = client.post(
        "/v1/evaluate",
        json={"emirate": "Sharjah", "code": "3", "number": "555"},
    )
    assert res_coded.status_code == 200
    assert res_coded.json()["plate_display"] == "SHARJAH 3 555"


def test_northern_emirates_supported():
    for emirate in ("Ajman", "Ras Al Khaimah", "Fujairah", "Umm Al Quwain"):
        res = client.post(
            "/v1/evaluate",
            json={"emirate": emirate, "code": "A", "number": "777"},
        )
        assert res.status_code == 200
        assert res.json()["fair_market_value_aed"] > 0


def test_live_sync_endpoint_mocked_and_protected(monkeypatch):
    called = {"count": 0}

    def fake_probe():
        called["count"] += 1
        return []

    monkeypatch.setattr(main, "probe_live_auction_inventory", fake_probe)
    monkeypatch.setattr(main, "can_trigger_sync", lambda: True)
    monkeypatch.delenv("ADMIN_API_KEY", raising=False)

    response = client.post("/v1/live-sync")
    assert response.status_code == 200
    assert "synchronization initiated" in response.json()["status"]
    assert called["count"] == 1

    # Cooldown guard returns 429
    monkeypatch.setattr(main, "can_trigger_sync", lambda: False)
    res_429 = client.post("/v1/live-sync")
    assert res_429.status_code == 429

    # Optional ADMIN_API_KEY enforcement returns 401 when missing/wrong
    monkeypatch.setenv("ADMIN_API_KEY", "secret-token")
    monkeypatch.setattr(main, "can_trigger_sync", lambda: True)
    res_401 = client.post("/v1/live-sync")
    assert res_401.status_code == 401
    res_ok = client.post("/v1/live-sync", headers={"X-API-Key": "secret-token"})
    assert res_ok.status_code == 200


def test_valuate_get_backwards_compatible():
    response = client.get("/valuate?code=A&plate=77777&emirate=dubai")
    assert response.status_code == 200
    data = response.json()
    assert data["fair_market_value_aed"] > 0
    assert data["estimated_value"] == data["fair_market_value_aed"]
    assert any("Super Solid" in p for p in data["patterns"])


def test_invalid_plate_validation():
    # 6 digits
    assert client.post("/v1/evaluate", json={"emirate": "Dubai", "code": "A", "number": "123456"}).status_code == 400
    # Non-numeric
    assert client.post("/v1/evaluate", json={"emirate": "Dubai", "code": "A", "number": "ABC"}).status_code == 400
    # Leading zero / zero plate
    assert client.post("/v1/evaluate", json={"emirate": "Dubai", "code": "A", "number": "007"}).status_code == 400
    assert client.post("/v1/evaluate", json={"emirate": "Dubai", "code": "A", "number": "0"}).status_code == 400
    # Missing code for Dubai
    assert client.post("/v1/evaluate", json={"emirate": "Dubai", "code": "", "number": "333"}).status_code == 400
    # Unsupported emirate
    assert client.post("/v1/evaluate", json={"emirate": "London", "code": "A", "number": "333"}).status_code == 400


def test_mcp_server_exact_and_non_exact():
    pytest.importorskip("mcp")
    import mcp_server

    # Previously crashed with TypeError when exact comp dict was passed to valuate()
    exact_json = mcp_server.evaluate_plate("dubai", "P", "7")
    exact_data = json.loads(exact_json)
    assert exact_data["plate_display"] == "DUBAI P 7"
    assert exact_data["matched_verified"] is True
    assert exact_data["fair_market_value_aed"] >= 55_000_000

    non_exact_json = mcp_server.evaluate_plate("dubai", "AA", "333")
    non_exact_data = json.loads(non_exact_json)
    assert non_exact_data["fair_market_value_aed"] > 0
    assert "breakdown" in non_exact_data

    comps_json = mcp_server.fetch_market_comps(emirate="dubai", limit=5, verified_only=True)
    comps_data = json.loads(comps_json)
    assert len(comps_data) > 0
    assert all(c["is_verified"] is True for c in comps_data)


def test_shared_valuation_pipeline_exact_and_non_exact():
    # Direct verification of the shared pipeline used by both FastAPI and FastMCP
    exact_data = main.run_valuation_pipeline("dubai", "P", "7")
    assert exact_data["plate_display"] == "DUBAI P 7"
    assert exact_data["matched_verified"] is True
    assert exact_data["fair_market_value_aed"] >= 55_000_000

    non_exact_data = main.run_valuation_pipeline("dubai", "AA", "333")
    assert non_exact_data["fair_market_value_aed"] > 0
    assert "breakdown" in non_exact_data


def test_live_cache_ttl_expiration(monkeypatch):
    monkeypatch.setattr(live_lookup, "_LAST_FETCH_TIME", 1000.0)
    assert live_lookup.is_cache_fresh(now=1200.0) is True
    assert live_lookup.is_cache_fresh(now=1700.0) is False


def test_standard_issue_api_response():
    for emirate, code, num in [
        ("Dubai", "K", "48291"),
        ("Abu Dhabi", "7", "84273"),
        ("Sharjah", "2", "45821"),
        ("Ajman", "A", "73918"),
        ("Dubai", "J", "48271"),
    ]:
        res = client.post(
            "/v1/evaluate",
            json={"emirate": emirate, "code": code, "number": num},
        )
        assert res.status_code == 200
        data = res.json()
        assert data["is_standard_issue"] is True
        assert data["market_tier"] == "standard_issue"
        assert data["fair_market_value_aed"] == 0
        assert data["low_estimate_aed"] == 0
        assert data["high_estimate_aed"] == 0
        assert data["liquidation_value_aed"] == 0
        assert data["dealer_ask_aed"] == 0
        assert data["ml_enhanced"] is False
        assert data["comps"] == []
        assert data["registration_fee_note"] is not None


def test_vintage_code_five_digit_api_response():
    res_a = client.post("/v1/evaluate", json={"emirate": "Dubai", "code": "A", "number": "48291"})
    assert res_a.status_code == 200
    d_a = res_a.json()
    assert d_a["is_standard_issue"] is False
    assert d_a["market_tier"] == "code_premium"
    assert d_a["fair_market_value_aed"] == 1_800
    assert d_a["comps"] == []

    res_aa = client.post("/v1/evaluate", json={"emirate": "Dubai", "code": "AA", "number": "48291"})
    assert res_aa.status_code == 200
    d_aa = res_aa.json()
    assert d_aa["market_tier"] == "code_premium"
    assert d_aa["fair_market_value_aed"] == 2_500

    res_ad1 = client.post("/v1/evaluate", json={"emirate": "Abu Dhabi", "code": "1", "number": "48291"})
    assert res_ad1.status_code == 200
    d_ad1 = res_ad1.json()
    assert d_ad1["market_tier"] == "code_premium"
    assert d_ad1["fair_market_value_aed"] == 2_500


def test_recalibrated_four_digit_prices():
    dxb = client.post("/v1/evaluate", json={"emirate": "Dubai", "code": "J", "number": "4829"}).json()
    assert 10_000 <= dxb["fair_market_value_aed"] < 25_000

    ajm = client.post("/v1/evaluate", json={"emirate": "Ajman", "code": "A", "number": "4829"}).json()
    assert 3_000 <= ajm["fair_market_value_aed"] < 10_000
