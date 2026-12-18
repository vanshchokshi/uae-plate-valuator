# UAE Plate Valuator: Multi-Source Market Intelligence Engine

A full-stack market intelligence platform designed to calculate the **Fair Market Value**, **Instant Liquidation Value** (-22%), and **Marketplace Ask Price** (+25%) of UAE vehicle license plates across **all 7 Emirates**.

The engine cross-references verified benchmarks across **Dubai RTA Official Auctions**, **Emirates Auction (Abu Dhabi / Sharjah / Northern Emirates Police)**, and **Verified Dealerships (Dubizzle / Alain Class / Pearl Motors)** alongside pattern-recognition heuristics, dynamic annual appreciation indexing, and a cross-validated Gradient Boosted ML residual engine.

---

## Verified Market Data Sources

The platform implements a modular **Multi-Source Aggregator** (`backend/sources/`):

1. **Official Government Auctions (`official_government`)**:
   * **Dubai RTA Grand & Online Auctions**: Historical clearing prices (Auctions 110–115).
   * **"Most Noble Numbers" Royal Charity Auctions**: Benchmark world-record sales (e.g., `DUBAI P 7` for 55M AED, `DUBAI AA 9` for 38M AED).
2. **Authorized Auction Concessionaires (`concessionaire`)**:
   * **Emirates Auction**: Official contracted auctioneer for Abu Dhabi Police, Sharjah Police, Ajman, Ras Al Khaimah, Fujairah, and Umm Al Quwain.
   * Automated Playwright scraper pipeline (`backend/live_lookup.py` + `backend/scraper.py`) with multi-emirate detection, TTL caching, and single-flight locking.
3. **Verified Dealer Marketplace (`dealer_marketplace`)**:
   * **Dubizzle Verified Transactions** & licensed luxury showrooms (Alain Class Motors, Pearl Motors, Deals on Wheels, VIP Number Plates UAE).

---

## System Architecture

* **Client / Frontend:** React Native & Web (Expo SDK 57, modular components under `frontend/src/`)
* **API / Backend:** FastAPI (Python 3.11+, Pydantic v2, Uvicorn)
* **Valuation & ML:** Heuristic prior (`backend/valuation.py`) + dynamic appreciation indexing (`backend/inflation.py`) + 5-fold cross-validated Gradient Boosted residual regressor (`backend/ml_engine.py`)
* **Database:** Embedded SQLite (`backend/auctions.db`) in WAL mode with `is_verified` separation between ground-truth sales and calibrated benchmark lots
* **Agent Integration:** FastMCP Server (`backend/mcp_server.py`) sharing the exact same valuation pipeline as the REST API
* **CI/CD:** GitHub Actions for backend pytest, Expo web build verification, and weekly autonomous scraping + ML retraining

---

## Key Features

* **All 7 UAE Emirates:** Dubai, Abu Dhabi (`CAT 1`–`50`), Sharjah (numeric `1`–`4` or classic uncoded), Ajman, Ras Al Khaimah, Fujairah, and Umm Al Quwain.
* **Live Interactive Physical Plate Preview:** Authentic emirate-specific license plate graphics update live as you type.
* **Transparent Factor Breakdown:** Displays base digit value, emirate factor, tiered code prestige, pattern multiplier, and ML residual adjustment.
* **Interactive Comps Explorer:** Filter auction comparables by emirate, digit length (`1D`–`5D`), verified-only status, or search text; tap any comp card to run a full valuation.
* **Offline Caching & Share/Brokerage:** `AsyncStorage` caches recent searches and emirate comps for offline viewing, plus one-tap Share/Copy and WhatsApp brokerage inquiry.

---

## Local Development

### 1. Backend Setup
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

To run the API server:
```powershell
uvicorn main:app --reload --port 8000
```
Interactive API docs: `http://localhost:8000/docs`

Optional backend environment variables:
```env
ALLOWED_ORIGINS=*
ADMIN_API_KEY=your-secret-key-for-live-sync
```

To run the automated test suite (isolated from live internet scraping):
```powershell
pytest -v
```

To run the autonomous Playwright scraper locally:
```powershell
pip install -r requirements-scraper.txt
playwright install chromium
python scraper.py
```

### 2. Frontend / Web Setup
```powershell
cd frontend
npm install
npx expo start
```
* Press `w` to launch in the web browser, or run `npm run build` to export the production static web bundle (`frontend/dist`).

Optional `frontend/.env`:
```env
EXPO_PUBLIC_API_URL=http://localhost:8000
EXPO_PUBLIC_WHATSAPP_NUMBER=971561294412
```
