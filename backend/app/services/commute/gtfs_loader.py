"""Download and parse the DART GTFS feed into a transit network for routing.

The network produced here feeds the Connection Scan Algorithm in ``csa_router``.
Everything is filtered to a single representative weekday and the morning
arrival window so the data set stays small and routing stays fast.
"""

from __future__ import annotations

import io
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

import httpx
import numpy as np
import pandas as pd

from ...config import GTFS_DIR, settings
from ..geo import haversine_m, parse_gtfs_time

GTFS_ZIP = GTFS_DIR / "google_transit.zip"

# Stops closer than this are linked by a walking transfer (footpath). Large
# enough to connect bus bays to rail platforms at DART transfer points.
FOOTPATH_RADIUS_M = 400.0


@dataclass
class TransitNetwork:
    """Compact, numpy-backed representation of the morning transit network."""

    stop_ids: list[str]
    stop_names: list[str]
    stop_lats: np.ndarray
    stop_lons: np.ndarray
    stop_index: dict[str, int]

    # Connections (vehicle hops), sorted later by the router.
    conn_dep_stop: np.ndarray
    conn_arr_stop: np.ndarray
    conn_dep_sec: np.ndarray
    conn_arr_sec: np.ndarray

    # Footpaths: for each stop index, list of (neighbour_index, walk_seconds).
    footpaths: dict[int, list[tuple[int, float]]] = field(default_factory=dict)

    feed_version: str = ""

    @property
    def num_stops(self) -> int:
        return len(self.stop_ids)

    @property
    def num_connections(self) -> int:
        return int(self.conn_dep_stop.shape[0])


def download_gtfs(force: bool = False) -> Path:
    """Download the DART GTFS zip to the data directory (cached unless ``force``)."""
    GTFS_DIR.mkdir(parents=True, exist_ok=True)
    if GTFS_ZIP.exists() and not force:
        return GTFS_ZIP

    urls = [settings.gtfs_url, settings.gtfs_url.replace("https://", "http://")]
    last_err: Exception | None = None
    headers = {"User-Agent": settings.user_agent}
    for url in urls:
        try:
            with httpx.Client(follow_redirects=True, timeout=120.0, headers=headers) as client:
                resp = client.get(url)
                resp.raise_for_status()
                GTFS_ZIP.write_bytes(resp.content)
                return GTFS_ZIP
        except Exception as exc:  # noqa: BLE001 - we try multiple URLs then give up
            last_err = exc
            continue
    raise RuntimeError(f"Could not download GTFS feed: {last_err}")


def _read_csv(zf: zipfile.ZipFile, name: str, **kwargs) -> pd.DataFrame:
    with zf.open(name) as fh:
        return pd.read_csv(fh, dtype=str, **kwargs)


def _weekday_service_ids(zf: zipfile.ZipFile) -> set[str]:
    """Service ids that run on a typical weekday (prefer calendar.txt)."""
    names = set(zf.namelist())
    service_ids: set[str] = set()
    if "calendar.txt" in names:
        cal = _read_csv(zf, "calendar.txt")
        weekday_cols = ["monday", "tuesday", "wednesday", "thursday", "friday"]
        present = [c for c in weekday_cols if c in cal.columns]
        if present:
            mask = cal[present].apply(lambda col: col == "1").any(axis=1)
            service_ids = set(cal.loc[mask, "service_id"].tolist())
    if not service_ids and "calendar_dates.txt" in names:
        # Fallback: feeds that rely solely on exceptions. Use the most common
        # added service id as a representative weekday service.
        cd = _read_csv(zf, "calendar_dates.txt")
        added = cd[cd.get("exception_type") == "1"]
        if not added.empty:
            service_ids = {added["service_id"].value_counts().idxmax()}
    return service_ids


def build_network() -> TransitNetwork:
    """Parse the cached GTFS zip into a :class:`TransitNetwork`.

    Raises if the feed is missing; callers fall back to a heuristic estimate.
    """
    if not GTFS_ZIP.exists():
        raise FileNotFoundError("GTFS feed not downloaded yet")

    with zipfile.ZipFile(GTFS_ZIP) as zf:
        names = set(zf.namelist())

        feed_version = ""
        if "feed_info.txt" in names:
            try:
                fi = _read_csv(zf, "feed_info.txt")
                if "feed_version" in fi.columns and len(fi):
                    feed_version = str(fi["feed_version"].iloc[0])
            except Exception:  # noqa: BLE001
                feed_version = ""

        stops = _read_csv(zf, "stops.txt")
        stops = stops.dropna(subset=["stop_lat", "stop_lon"])
        stops["stop_lat"] = pd.to_numeric(stops["stop_lat"], errors="coerce")
        stops["stop_lon"] = pd.to_numeric(stops["stop_lon"], errors="coerce")
        stops = stops.dropna(subset=["stop_lat", "stop_lon"]).reset_index(drop=True)

        service_ids = _weekday_service_ids(zf)
        trips = _read_csv(zf, "trips.txt")
        if service_ids:
            trips = trips[trips["service_id"].isin(service_ids)]
        valid_trip_ids = set(trips["trip_id"].tolist())

        # stop_times is the largest file; read only what we need.
        st = _read_csv(
            zf,
            "stop_times.txt",
            usecols=lambda c: c in {"trip_id", "stop_id", "arrival_time", "departure_time", "stop_sequence"},
        )

    st = st[st["trip_id"].isin(valid_trip_ids)].copy()
    st["arr_sec"] = st["arrival_time"].map(parse_gtfs_time)
    st["dep_sec"] = st["departure_time"].map(parse_gtfs_time)
    st["seq"] = pd.to_numeric(st["stop_sequence"], errors="coerce")
    st = st.dropna(subset=["arr_sec", "dep_sec", "seq"])
    st = st.sort_values(["trip_id", "seq"], kind="stable")

    # Build vehicle connections between consecutive stops of each trip.
    st["next_stop"] = st.groupby("trip_id", sort=False)["stop_id"].shift(-1)
    st["next_arr"] = st.groupby("trip_id", sort=False)["arr_sec"].shift(-1)
    conns = st.dropna(subset=["next_stop", "next_arr"]).copy()

    # Restrict to the morning arrival window to keep routing fast and relevant.
    lo = settings.earliest_depart_seconds
    hi = settings.arrive_by_seconds
    conns = conns[(conns["dep_sec"] >= lo) & (conns["next_arr"] <= hi)]
    # Guard against malformed rows where arrival precedes departure.
    conns = conns[conns["next_arr"] >= conns["dep_sec"]]

    # Index only the stops that actually participate.
    used_ids = pd.unique(pd.concat([conns["stop_id"], conns["next_stop"]], ignore_index=True))
    stops_used = stops[stops["stop_id"].isin(set(used_ids))].reset_index(drop=True)

    stop_ids = stops_used["stop_id"].tolist()
    stop_names = stops_used.get("stop_name", pd.Series([""] * len(stops_used))).fillna("").tolist()
    stop_lats = stops_used["stop_lat"].to_numpy(dtype=float)
    stop_lons = stops_used["stop_lon"].to_numpy(dtype=float)
    stop_index = {sid: i for i, sid in enumerate(stop_ids)}

    # Drop connections whose endpoints we could not geolocate.
    conns = conns[conns["stop_id"].isin(stop_index) & conns["next_stop"].isin(stop_index)]

    conn_dep_stop = conns["stop_id"].map(stop_index).to_numpy(dtype=np.int32)
    conn_arr_stop = conns["next_stop"].map(stop_index).to_numpy(dtype=np.int32)
    conn_dep_sec = conns["dep_sec"].to_numpy(dtype=np.int32)
    conn_arr_sec = conns["next_arr"].to_numpy(dtype=np.int32)

    footpaths = _build_footpaths(stop_lats, stop_lons)

    return TransitNetwork(
        stop_ids=stop_ids,
        stop_names=stop_names,
        stop_lats=stop_lats,
        stop_lons=stop_lons,
        stop_index=stop_index,
        conn_dep_stop=conn_dep_stop,
        conn_arr_stop=conn_arr_stop,
        conn_dep_sec=conn_dep_sec,
        conn_arr_sec=conn_arr_sec,
        footpaths=footpaths,
        feed_version=feed_version,
    )


def _build_footpaths(lats: np.ndarray, lons: np.ndarray) -> dict[int, list[tuple[int, float]]]:
    """Link nearby stops with walking transfers using a coarse spatial grid."""
    footpaths: dict[int, list[tuple[int, float]]] = {}
    n = len(lats)
    if n == 0:
        return footpaths

    # Bucket stops into a grid sized to the footpath radius so that checking the
    # 3x3 neighbourhood of cells is guaranteed to cover the search radius.
    cell = FOOTPATH_RADIUS_M / 111_000.0  # metres -> approx degrees latitude
    grid: dict[tuple[int, int], list[int]] = {}
    for i in range(n):
        key = (int(lats[i] / cell), int(lons[i] / cell))
        grid.setdefault(key, []).append(i)

    speed = settings.walk_speed_m_per_min
    for i in range(n):
        gx, gy = int(lats[i] / cell), int(lons[i] / cell)
        neighbours: list[tuple[int, float]] = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for j in grid.get((gx + dx, gy + dy), ()):  # type: ignore[arg-type]
                    if j == i:
                        continue
                    d = haversine_m(lats[i], lons[i], lats[j], lons[j])
                    if d <= FOOTPATH_RADIUS_M:
                        neighbours.append((j, (d / speed) * 60.0))
        if neighbours:
            footpaths[i] = neighbours
    return footpaths
