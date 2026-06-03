"""Seed / rebuild the House Hunt database.

Usage (from the backend/ directory):

    python scripts/seed.py                # curated + live(if key) + commute cache
    python scripts/seed.py --scrape       # also scrape apartments.com
    python scripts/seed.py --force-gtfs   # re-download the DART GTFS feed
    python scripts/seed.py --skip-gtfs    # skip transit cache (uses fallback estimate)
    python scripts/seed.py --no-live      # skip the RentCast live source
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

# Make the `app` package importable when run as a plain script.
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.services.commute.csa_router import build_and_cache  # noqa: E402
from app.services.pipeline import run_pipeline  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed the House Hunt database")
    parser.add_argument("--force-gtfs", action="store_true", help="Re-download the GTFS feed")
    parser.add_argument("--skip-gtfs", action="store_true", help="Skip the transit commute cache")
    parser.add_argument("--scrape", action="store_true", help="Include the apartments.com scraper")
    parser.add_argument("--no-live", action="store_true", help="Skip the RentCast live source")
    args = parser.parse_args()

    print("==> Creating database tables ...")
    Base.metadata.create_all(bind=engine)

    if not args.skip_gtfs:
        print("==> Building DART transit commute cache (download + parse + CSA) ...")
        try:
            summary = build_and_cache(force_download=args.force_gtfs)
            print(
                f"    GTFS feed {summary['feed_version'] or '(unknown version)'}: "
                f"{summary['reachable_stops']}/{summary['total_stops']} stops reachable, "
                f"{summary['connections']} morning connections."
            )
        except Exception as exc:  # noqa: BLE001
            print(f"    WARNING: could not build transit cache ({exc}).")
            print("    The commute engine will fall back to a distance-based estimate.")
    else:
        print("==> Skipping transit cache (using fallback estimate).")

    print("==> Running ingest pipeline ...")
    db = SessionLocal()
    try:
        result = run_pipeline(db, run_live=not args.no_live, run_scrape=args.scrape)
    finally:
        db.close()

    print(f"    Done in {result['duration_seconds']}s.")
    print(f"    Sources: {result['fetched']}")
    print(f"    Added {result['added']}, updated {result['updated']}, total {result['total_properties']}.")
    for msg in result["messages"]:
        print(f"      - {msg}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
