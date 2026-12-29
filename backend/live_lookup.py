"""
Live Auction Lookup & Shared Emirates Auction Scraper
Single source of truth for crawling live active auction listings with TTL caching,
single-flight concurrency protection, and multi-emirate detection.
"""

import re
import time
import threading
from datetime import datetime
from typing import Optional, Dict, Any, List

from database import db

# In-memory cache for live active auction listings
_LIVE_INVENTORY_CACHE: Dict[str, Dict[str, Any]] = {}
_LAST_FETCH_TIME: float = 0.0
CACHE_TTL_SECONDS: float = 600.0  # 10 minutes cache freshness
SYNC_COOLDOWN_SECONDS: float = 120.0  # Prevent DoS spamming of headless Chromium
_CRAWL_LOCK = threading.Lock()

EMIRATE_URL_TOKENS = {
    "dubai": "dubai",
    "dxb": "dubai",
    "abudhabi": "abu dhabi",
    "abu-dhabi": "abu dhabi",
    "abu_dhabi": "abu dhabi",
    "ad": "abu dhabi",
    "sharjah": "sharjah",
    "shj": "sharjah",
    "ajman": "ajman",
    "ajm": "ajman",
    "rak": "ras al khaimah",
    "rasalkhaimah": "ras al khaimah",
    "fujairah": "fujairah",
    "fuj": "fujairah",
    "uaq": "umm al quwain",
    "ummalquwain": "umm al quwain",
}


def _detect_emirate(img_src: str, card_text: str) -> str:
    """Infer emirate from CDN image path or card text instead of hardcoding Dubai."""
    combined = f"{img_src} {card_text}".lower()
    for token, canonical in EMIRATE_URL_TOKENS.items():
        if re.search(rf"(?:^|[^a-z]){re.escape(token)}(?:$|[^a-z])", combined):
            return canonical
    return "dubai"


def _format_scraped_plate(emirate: str, code: str, num: str) -> str:
    em_upper = emirate.upper()
    code_upper = code.strip().upper()
    if emirate == "abu dhabi" and code_upper.isdigit():
        return f"ABU DHABI CAT {code_upper} {num}"
    if code_upper:
        return f"{em_upper} {code_upper} {num}"
    return f"{em_upper} {num}"


def is_cache_fresh(now: Optional[float] = None) -> bool:
    """Return True if the in-memory live inventory cache is within CACHE_TTL_SECONDS."""
    current = time.time() if now is None else now
    return _LAST_FETCH_TIME > 0 and (current - _LAST_FETCH_TIME) < CACHE_TTL_SECONDS


def can_trigger_sync(now: Optional[float] = None) -> bool:
    """Check whether enough time has passed since the last sync to allow a new crawl."""
    current = time.time() if now is None else now
    if _CRAWL_LOCK.locked():
        return False
    return _LAST_FETCH_TIME == 0.0 or (current - _LAST_FETCH_TIME) >= SYNC_COOLDOWN_SECONDS


def probe_live_auction_inventory(
    source_label: str = "Emirates Auction Live Active",
    wait_timeout_ms: int = 12000,
    force: bool = False,
) -> List[Dict[str, Any]]:
    """
    Executes a single-flight headless Chromium scan of current live active auction
    listings from Emirates Auction. Updates in-memory cache and persists to SQLite.
    """
    global _LIVE_INVENTORY_CACHE, _LAST_FETCH_TIME

    if not force and is_cache_fresh() and _LIVE_INVENTORY_CACHE:
        return list(_LIVE_INVENTORY_CACHE.values())

    acquired = _CRAWL_LOCK.acquire(blocking=False)
    if not acquired:
        return list(_LIVE_INVENTORY_CACHE.values())

    comps: List[Dict[str, Any]] = []
    current_date = datetime.now().strftime("%b %Y")

    try:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            try:
                page = browser.new_page()
                page.goto(
                    "https://www.emiratesauction.com/plates/uae-plates/online",
                    wait_until="domcontentloaded",
                    timeout=15000,
                )
                try:
                    page.wait_for_selector('div[id^="CARD_PRICE_"]', timeout=wait_timeout_ms)
                except Exception:
                    pass

                cards = page.locator('div[id^="CARD_PRICE_"]').all()
                fresh_cache: Dict[str, Dict[str, Any]] = {}

                for card in cards:
                    try:
                        img_locator = card.locator('img[src*="/PLATES/"]').first
                        price_locator = card.locator("span.safari-weight-500").first

                        if img_locator.count() == 0 or price_locator.count() == 0:
                            continue

                        img_src = img_locator.get_attribute("src") or ""
                        price_text = price_locator.inner_text()
                        card_text = card.inner_text() or ""

                        match = re.search(
                            r"/PLATES/([^/]+)/([0-9]+)\.png", img_src, re.IGNORECASE
                        )
                        if match:
                            code = match.group(1).upper()
                            num = match.group(2)
                        else:
                            parts = img_src.split("/")
                            if len(parts) < 2:
                                continue
                            code = parts[-2].upper()
                            num = parts[-1].replace(".png", "").split("?")[0]
                            if not num.isdigit():
                                continue

                        # Ignore malformed leading-zero or out-of-range numbers
                        if not (1 <= len(num) <= 5) or num.startswith("0"):
                            continue

                        clean_price = re.sub(r"[^\d]", "", price_text)
                        if not clean_price:
                            continue
                        price = int(clean_price)
                        if price <= 0:
                            continue

                        emirate = _detect_emirate(img_src, card_text)
                        # Dubai never uses numeric/zero codes (CDN uses '0' for uncoded other-emirate plates)
                        if emirate == "dubai" and not code.isalpha():
                            continue
                        plate_display = _format_scraped_plate(emirate, code, num)

                        record = {
                            "emirate": emirate,
                            "code": code,
                            "number": num,
                            "digit_count": len(num),
                            "plate": plate_display,
                            "price_aed": price,
                            "date": current_date,
                            "source": source_label,
                            "is_verified": 1,
                        }
                        comps.append(record)
                        fresh_cache[plate_display.upper()] = record
                    except Exception:
                        continue

                if fresh_cache:
                    _LIVE_INVENTORY_CACHE = fresh_cache
            finally:
                browser.close()

        if comps:
            db.insert_comps(comps)
        _LAST_FETCH_TIME = time.time()
    except Exception as e:
        print(f"Live auction scan encountered non-fatal error: {e}")
    finally:
        _CRAWL_LOCK.release()

    return comps


def search_live_auction(
    emirate: str,
    code: str,
    number: str,
    allow_live_crawl: bool = False,
) -> Optional[Dict[str, Any]]:
    """
    Search live active auction inventory for a specific plate.
    Respects CACHE_TTL_SECONDS so stale cached bids expire automatically.
    """
    em_clean = emirate.strip().lower()
    plate_key = _format_scraped_plate(em_clean, code, number.strip()).upper()

    # 1. Check in-memory active cache only if fresh
    if is_cache_fresh() and plate_key in _LIVE_INVENTORY_CACHE:
        return _LIVE_INVENTORY_CACHE[plate_key]

    # 2. Probe live crawl if explicitly requested and cache is stale/empty
    if allow_live_crawl:
        probe_live_auction_inventory()
        if plate_key in _LIVE_INVENTORY_CACHE:
            return _LIVE_INVENTORY_CACHE[plate_key]

    return None
