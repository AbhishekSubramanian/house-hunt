"""Fill latitude/longitude for every curated listing and write it back to JSON.

Uses the free, key-less US Census geocoder first (very reliable for US street
addresses), then OpenStreetMap Nominatim, then a ZIP-centroid fallback so every
property ends up with coordinates and the dataset is fully self-contained.

Run from the backend/ directory:  python scripts/geocode_curated.py
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import httpx

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.config import DATA_DIR  # noqa: E402
from app.services.geocode import geocode as nominatim_geocode  # noqa: E402

CURATED_FILE = DATA_DIR / "curated_listings.json"
CENSUS_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"

# Approximate ZIP centroids (last-resort fallback only).
ZIP_CENTROIDS = {
    "75038": (32.8730, -96.9620),
    "75039": (32.8760, -96.9400),
    "75062": (32.8360, -96.9720),
    "75061": (32.8200, -96.9530),
    "75063": (32.9240, -96.9650),
}


def census_geocode(address: str) -> tuple[float, float] | None:
    params = {"address": address, "benchmark": "Public_AR_Current", "format": "json"}
    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(CENSUS_URL, params=params)
            resp.raise_for_status()
            matches = resp.json().get("result", {}).get("addressMatches", [])
    except Exception:  # noqa: BLE001
        return None
    if not matches:
        return None
    coords = matches[0].get("coordinates", {})
    if "x" in coords and "y" in coords:
        return float(coords["y"]), float(coords["x"])
    return None


def main() -> int:
    raw = json.loads(CURATED_FILE.read_text(encoding="utf-8"))
    props = raw["properties"]
    filled = census = osm = centroid = already = 0

    for p in props:
        if p.get("lat") is not None and p.get("lng") is not None:
            already += 1
            continue
        one_line = f"{p['address']}, {p['city']}, {p['state']} {p['zip_code']}"
        coords = census_geocode(one_line)
        source = "census"
        if not coords:
            coords = nominatim_geocode(one_line)
            source = "nominatim"
        if not coords:
            coords = ZIP_CENTROIDS.get(p["zip_code"])
            source = "zip-centroid"
        if coords:
            p["lat"], p["lng"] = round(coords[0], 6), round(coords[1], 6)
            filled += 1
            census += source == "census"
            osm += source == "nominatim"
            centroid += source == "zip-centroid"
            print(f"  [{source:12}] {p['name']:34} -> {p['lat']}, {p['lng']}")
        else:
            print(f"  [FAILED      ] {p['name']}")
        time.sleep(0.3)

    CURATED_FILE.write_text(json.dumps(raw, indent=2), encoding="utf-8")
    print(
        f"\nGeocoded {filled} properties "
        f"(census={census}, nominatim={osm}, centroid={centroid}; already had coords={already})."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
