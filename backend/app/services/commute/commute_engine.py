"""Resolve any home coordinate to a door-to-door commute to the office.

Uses the precomputed per-stop commute cache (GTFS + CSA) for the transit leg,
plus a driving estimate (OSRM with a haversine fallback).  If the cache is
missing entirely (e.g. GTFS could not be downloaded) it degrades gracefully to
a distance-based heuristic so the application always returns something sensible.
"""

from __future__ import annotations

import threading

import httpx
import numpy as np

from ...config import settings
from ..geo import haversine_m
from .csa_router import CACHE_FILE, load_cache


class CommuteEngine:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._mtime: float | None = None
        self._stop_lat = np.array([], dtype=float)
        self._stop_lon = np.array([], dtype=float)
        self._stop_commute = np.array([], dtype=float)
        self._stop_names: list[str] = []
        self._loaded = False
        self._osrm_ok = True
        self._reload_if_needed()

    # -- cache management -------------------------------------------------------
    def _reload_if_needed(self) -> None:
        try:
            mtime = CACHE_FILE.stat().st_mtime if CACHE_FILE.exists() else None
        except OSError:
            mtime = None
        if mtime == self._mtime and self._loaded:
            return
        with self._lock:
            data = load_cache()
            if data and data.get("stops"):
                stops = data["stops"]
                self._stop_lat = np.array([s["lat"] for s in stops], dtype=float)
                self._stop_lon = np.array([s["lon"] for s in stops], dtype=float)
                self._stop_commute = np.array([s["commute_min"] for s in stops], dtype=float)
                self._stop_names = [s.get("name", "") for s in stops]
                self._loaded = True
            else:
                self._loaded = False
            self._mtime = mtime

    @property
    def method(self) -> str:
        return "gtfs_csa" if self._loaded else "estimate_fallback"

    # -- driving ----------------------------------------------------------------
    def _drive_minutes(self, lat: float, lng: float) -> tuple[float, float]:
        """Return (minutes, distance_km). Tries OSRM once, else haversine estimate."""
        straight_km = haversine_m(lat, lng, settings.office_lat, settings.office_lng) / 1000.0
        if self._osrm_ok:
            try:
                url = (
                    f"{settings.osrm_base_url}/route/v1/driving/"
                    f"{lng},{lat};{settings.office_lng},{settings.office_lat}"
                )
                with httpx.Client(timeout=6.0, headers={"User-Agent": settings.user_agent}) as client:
                    resp = client.get(url, params={"overview": "false"})
                    resp.raise_for_status()
                    route = resp.json()["routes"][0]
                    return route["duration"] / 60.0, route["distance"] / 1000.0
            except Exception:  # noqa: BLE001 - disable OSRM for the rest of the batch
                self._osrm_ok = False
        # Heuristic: road distance ~1.3x straight line at ~32 km/h effective urban speed.
        road_km = straight_km * 1.3
        minutes = (road_km / 32.0) * 60.0
        return minutes, road_km

    # -- public API -------------------------------------------------------------
    def compute(self, lat: float, lng: float) -> dict:
        self._reload_if_needed()
        drive_min, drive_km = self._drive_minutes(lat, lng)

        if not self._loaded or self._stop_lat.size == 0:
            return self._fallback(lat, lng, drive_min, drive_km)

        # Distance from home to every reachable stop.
        dist_m = _haversine_array(lat, lng, self._stop_lat, self._stop_lon)
        within = dist_m <= settings.max_walk_to_stop_m
        if not np.any(within):
            # No genuinely walkable reachable stop. If the closest one is within a
            # tolerable walk, use it; otherwise this home is effectively transit-poor
            # and we report a driving-based estimate rather than a phantom long walk.
            nearest = int(np.argmin(dist_m))
            if dist_m[nearest] <= settings.far_stop_walk_limit_m:
                walk_min = dist_m[nearest] / settings.walk_speed_m_per_min
                total = walk_min + float(self._stop_commute[nearest])
                return self._finalize(total, drive_min, walk_min, self._stop_names[nearest], drive_km, "gtfs_csa_far")
            return self._fallback(lat, lng, drive_min, drive_km)

        walk_min = dist_m[within] / settings.walk_speed_m_per_min
        totals = walk_min + self._stop_commute[within]
        best_local = int(np.argmin(totals))
        idxs = np.nonzero(within)[0]
        best = int(idxs[best_local])
        total = float(totals[best_local])
        best_walk = float(dist_m[best] / settings.walk_speed_m_per_min)
        return self._finalize(total, drive_min, best_walk, self._stop_names[best], drive_km, "gtfs_csa")

    def _finalize(
        self, total: float, drive_min: float, walk_min: float, station: str, drive_km: float, method: str
    ) -> dict:
        """Guard against CSA artifacts: if a transit time is implausibly high versus
        driving (sparse-network routing quirk), report an honest driving-based estimate.
        """
        plausible_cap = drive_min * 3.5 + 25.0
        if total <= plausible_cap:
            return self._result(total, drive_min, walk_min, station, drive_km, method)
        est = min(settings.max_reasonable_commute_min, drive_min * 2.5 + 15.0)
        return {
            "commute_transit_min": round(est, 1),
            "commute_drive_min": round(drive_min, 1),
            "walk_to_station_min": round(walk_min, 1),
            "nearest_station": station,
            "transit_detail": {
                "method": "estimate_capped",
                "drive_distance_km": round(drive_km, 2),
                "note": "Limited direct transit; time estimated from driving distance.",
                "raw_csa_min": round(total, 1),
            },
        }

    def _result(
        self, transit_min: float, drive_min: float, walk_min: float, station: str, drive_km: float, method: str
    ) -> dict:
        return {
            "commute_transit_min": round(transit_min, 1),
            "commute_drive_min": round(drive_min, 1),
            "walk_to_station_min": round(walk_min, 1),
            "nearest_station": station,
            "transit_detail": {
                "method": method,
                "drive_distance_km": round(drive_km, 2),
                "transit_leg_min": round(transit_min - walk_min, 1),
            },
        }

    def _fallback(self, lat: float, lng: float, drive_min: float, drive_km: float) -> dict:
        # Transit-poor location: approximate transit from driving time. Suburban
        # bus journeys with transfers typically run ~2.5x driving time plus access
        # overhead, which is far more honest than a phantom multi-km walk.
        transit_min = min(settings.max_reasonable_commute_min, drive_min * 2.5 + 15.0)
        return {
            "commute_transit_min": round(transit_min, 1),
            "commute_drive_min": round(drive_min, 1),
            "walk_to_station_min": None,
            "nearest_station": "",
            "transit_detail": {
                "method": "estimate_fallback",
                "drive_distance_km": round(drive_km, 2),
                "note": "GTFS unavailable; transit time estimated from driving distance.",
            },
        }


def _haversine_array(lat: float, lng: float, lats: np.ndarray, lons: np.ndarray) -> np.ndarray:
    r = 6_371_000.0
    phi1 = np.radians(lat)
    phi2 = np.radians(lats)
    dphi = np.radians(lats - lat)
    dlmb = np.radians(lons - lng)
    a = np.sin(dphi / 2.0) ** 2 + np.cos(phi1) * np.cos(phi2) * np.sin(dlmb / 2.0) ** 2
    return 2.0 * r * np.arcsin(np.minimum(1.0, np.sqrt(a)))


_engine: CommuteEngine | None = None
_engine_lock = threading.Lock()


def get_commute_engine() -> CommuteEngine:
    global _engine
    if _engine is None:
        with _engine_lock:
            if _engine is None:
                _engine = CommuteEngine()
    return _engine
