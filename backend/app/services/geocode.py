"""Lightweight, cached geocoder backed by OpenStreetMap Nominatim.

Curated listings ship with coordinates already, so this is mostly used for
scraped / live listings that arrive without lat-lng.  Results are cached to
disk and requests are rate-limited to respect Nominatim's usage policy.
"""

from __future__ import annotations

import json
import threading
import time

import httpx

from ..config import CACHE_DIR, settings

_CACHE_FILE = CACHE_DIR / "geocode.json"
_lock = threading.Lock()
_cache: dict[str, list[float]] | None = None
_last_call = 0.0


def _load() -> dict[str, list[float]]:
    global _cache
    if _cache is None:
        if _CACHE_FILE.exists():
            try:
                _cache = json.loads(_CACHE_FILE.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, OSError):
                _cache = {}
        else:
            _cache = {}
    return _cache


def _save() -> None:
    if _cache is None:
        return
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    _CACHE_FILE.write_text(json.dumps(_cache), encoding="utf-8")


def geocode(query: str) -> tuple[float, float] | None:
    """Return (lat, lng) for a free-form address, or None if it cannot be found."""
    global _last_call
    if not query or not query.strip():
        return None
    cache = _load()
    key = query.strip().lower()
    if key in cache:
        lat, lng = cache[key]
        return lat, lng

    with _lock:
        # Respect ~1 request/second Nominatim policy.
        delta = time.time() - _last_call
        if delta < 1.1:
            time.sleep(1.1 - delta)
        try:
            with httpx.Client(timeout=10.0, headers={"User-Agent": settings.user_agent}) as client:
                resp = client.get(
                    settings.nominatim_url,
                    params={"q": query, "format": "json", "limit": 1, "countrycodes": "us"},
                )
                _last_call = time.time()
                resp.raise_for_status()
                data = resp.json()
        except Exception:  # noqa: BLE001
            return None

    if not data:
        return None
    try:
        lat = float(data[0]["lat"])
        lng = float(data[0]["lon"])
    except (KeyError, ValueError, IndexError):
        return None
    cache[key] = [lat, lng]
    _save()
    return lat, lng
