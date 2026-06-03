"""Connection Scan Algorithm (arrive-by variant) over the DART morning network.

We answer a single one-to-all query: *given that you must reach the office by
9:00 AM, what is the latest you can leave each transit stop?*  The door-to-stop
commute is then ``arrive_by - latest_departure``.  Computing this once lets the
commute engine resolve any home location with a cheap nearest-stop lookup.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone

import numpy as np

from ...config import CACHE_DIR, settings
from ..geo import haversine_m
from .gtfs_loader import TransitNetwork, build_network, download_gtfs

CACHE_FILE = CACHE_DIR / "stop_commute.json"
_NEG = -1e18


def compute_stop_commutes(net: TransitNetwork) -> np.ndarray:
    """Return an array of door-from-stop commute minutes (NaN where unreachable)."""
    n = net.num_stops
    latest = np.full(n, _NEG, dtype=float)
    arrive_by = float(settings.arrive_by_seconds)
    speed = settings.walk_speed_m_per_min
    buffer_sec = settings.transfer_buffer_min * 60.0

    # 1. Seed stops within walking distance of the office.
    seeds: list[int] = []
    for i in range(n):
        d = haversine_m(net.stop_lats[i], net.stop_lons[i], settings.office_lat, settings.office_lng)
        if d <= settings.office_walk_radius_m:
            val = arrive_by - (d / speed) * 60.0
            if val > latest[i]:
                latest[i] = val
                seeds.append(i)

    # Propagate footpaths out of the seeds so adjacent stops are reachable too.
    for i in seeds:
        base = latest[i]
        for j, w_sec in net.footpaths.get(i, ()):  # type: ignore[union-attr]
            cand = base - w_sec
            if cand > latest[j]:
                latest[j] = cand

    if net.num_connections == 0:
        return np.where(latest > _NEG / 2, (arrive_by - latest) / 60.0, np.nan)

    # 2. Scan connections in decreasing arrival time.
    order = np.argsort(-net.conn_arr_sec, kind="stable")
    dep_stop = net.conn_dep_stop[order]
    arr_stop = net.conn_arr_stop[order]
    dep_sec = net.conn_dep_sec[order].astype(float)
    arr_sec = net.conn_arr_sec[order].astype(float)
    footpaths = net.footpaths

    m = order.shape[0]
    for k in range(m):
        a = arr_stop[k]
        # Can we still make our onward journey after alighting here?
        if arr_sec[k] + buffer_sec <= latest[a]:
            ds = dep_stop[k]
            d_time = dep_sec[k]
            if d_time > latest[ds]:
                latest[ds] = d_time
                # Walking transfer: be at a nearby stop and walk over to board here.
                for j, w_sec in footpaths.get(int(ds), ()):  # type: ignore[union-attr]
                    cand = d_time - w_sec
                    if cand > latest[j]:
                        latest[j] = cand

    return np.where(latest > _NEG / 2, (arrive_by - latest) / 60.0, np.nan)


def build_and_cache(force_download: bool = False) -> dict:
    """Download (if needed) + parse GTFS, run CSA, and persist the stop-commute cache."""
    download_gtfs(force=force_download)
    net = build_network()
    commute_min = compute_stop_commutes(net)

    reachable = ~np.isnan(commute_min)
    stops_payload = [
        {
            "id": net.stop_ids[i],
            "name": net.stop_names[i],
            "lat": round(float(net.stop_lats[i]), 6),
            "lon": round(float(net.stop_lons[i]), 6),
            "commute_min": round(float(commute_min[i]), 2),
        }
        for i in range(net.num_stops)
        if reachable[i]
    ]

    payload = {
        "feed_version": net.feed_version,
        "computed_at": datetime.now(timezone.utc).isoformat(),
        "arrive_by_seconds": settings.arrive_by_seconds,
        "office": {"lat": settings.office_lat, "lng": settings.office_lng, "label": settings.office_label},
        "num_stops_total": net.num_stops,
        "num_stops_reachable": len(stops_payload),
        "num_connections": net.num_connections,
        "stops": stops_payload,
    }

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_FILE.write_text(json.dumps(payload), encoding="utf-8")
    return {
        "feed_version": net.feed_version,
        "reachable_stops": len(stops_payload),
        "total_stops": net.num_stops,
        "connections": net.num_connections,
    }


def load_cache() -> dict | None:
    if not CACHE_FILE.exists():
        return None
    try:
        return json.loads(CACHE_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None
