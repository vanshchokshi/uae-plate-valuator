"""
Autonomous Scraper CLI for Emirates Auction Live Inventory.
Delegates scraping to the shared single-source-of-truth crawler in live_lookup.py
and optionally retrains ML weights when new verified comps are discovered.
"""

from database import db
from live_lookup import probe_live_auction_inventory


def run_scraper(retrain_ml: bool = True) -> int:
    print("Starting Emirates Auction live inventory scan...")
    before = db.count_comps()
    comps = probe_live_auction_inventory(
        source_label="Emirates Auction Live",
        wait_timeout_ms=20000,
        force=True,
    )
    after = db.count_comps()
    inserted = max(after - before, 0)

    if comps:
        print(
            f"Pipeline complete: Scraped {len(comps)} live market comps. "
            f"Newly inserted into SQLite: {inserted}. Total in DB: {after}."
        )
        if retrain_ml and inserted > 0:
            from ml_engine import ml_engine

            metrics = ml_engine.train_model()
            print(f"ML weights updated: {metrics}")
    else:
        print("No market comps found during scan.")

    return inserted


if __name__ == "__main__":
    run_scraper()
