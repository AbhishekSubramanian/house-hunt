"""Smoke-test the running API's filters (dev utility). Backend must be on :8000."""

from __future__ import annotations

import httpx

BASE = "http://127.0.0.1:8000/api"


def total(params: dict) -> int:
    r = httpx.get(f"{BASE}/listings", params={**params, "limit": 1}, timeout=20)
    r.raise_for_status()
    return r.json()["total"]


def main() -> int:
    checks = [
        ("all qualifying", {}),
        ("max_rent=1000", {"max_rent": 1000}),
        ("neighborhood=Valley Ranch", {"neighborhood": "Valley Ranch"}),
        ("beds=2", {"beds": 2}),
        ("beds=0 (studio)", {"beds": 0}),
        ("min_safety=85", {"min_safety": 85}),
        ("min_pest=80", {"min_pest": 80}),
        ("max_commute=20", {"max_commute": 20}),
        ("amenity=EV Charging", {"amenity": "EV Charging"}),
        ("search=stella", {"search": "stella"}),
        ("qualifying_only=false", {"qualifying_only": "false"}),
    ]
    for label, params in checks:
        try:
            print(f"  {label:32} -> {total(params)}")
        except Exception as e:  # noqa: BLE001
            print(f"  {label:32} -> ERROR {e}")

    gj = httpx.get(f"{BASE}/listings.geojson", timeout=20).json()
    print(f"  geojson features                 -> {len(gj['features'])}")
    detail = httpx.get(f"{BASE}/listings/the-stella", timeout=20)
    print(f"  detail the-stella                -> {detail.status_code} {detail.json().get('name')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
