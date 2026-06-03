"""Central application configuration.

All tunable parameters (destination coordinates, commute model assumptions,
external data sources, search area) live here so the rest of the codebase reads
from a single source of truth.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/ directory (parent of the app package)
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
GTFS_DIR = DATA_DIR / "gtfs"
CACHE_DIR = DATA_DIR / "cache"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "House Hunt API"
    database_url: str = f"sqlite:///{(DATA_DIR / 'house_hunt.db').as_posix()}"

    # --- External data sources -------------------------------------------------
    gtfs_url: str = "https://www.dart.org/transitdata/latest/google_transit.zip"
    rentcast_api_key: str = ""
    rentcast_base_url: str = "https://api.rentcast.io/v1"
    osrm_base_url: str = "https://router.project-osrm.org"
    nominatim_url: str = "https://nominatim.openstreetmap.org/search"
    user_agent: str = "HouseHuntApp/1.0 (apartment finder near Verizon Las Colinas)"

    # --- Destination: Verizon office / DART Hidden Ridge Station ---------------
    office_lat: float = 32.882213
    office_lng: float = -96.954293
    office_label: str = "Verizon Corporate Office (600 Hidden Ridge)"
    station_lat: float = 32.882213
    station_lng: float = -96.954293
    station_label: str = "DART Hidden Ridge Station (Orange Line)"

    # --- Commute model assumptions --------------------------------------------
    # We answer "arrive at the office by 9:00 AM on a weekday" queries.
    arrive_by_seconds: int = 9 * 3600
    # Wide enough to capture long multi-leg suburban journeys (we still report the
    # *latest* feasible departure, i.e. the minimum commute).
    earliest_depart_seconds: int = int(4.5 * 3600)  # 4:30 AM
    walk_speed_m_per_min: float = 80.0  # ~4.8 km/h
    max_walk_to_stop_m: float = 1300.0  # furthest a home-origin walk is considered
    # Beyond this, a "nearest reachable stop" is treated as not genuinely walkable
    # and we fall back to a driving-based transit estimate instead of a phantom walk.
    far_stop_walk_limit_m: float = 2600.0
    office_walk_radius_m: float = 1600.0  # stops considered "walkable to office"
    transfer_buffer_min: float = 3.0
    max_reasonable_commute_min: float = 120.0

    # --- Live source search area ----------------------------------------------
    search_zips: list[str] = [
        "75038",
        "75039",
        "75063",
        "75062",
        "75061",
        "75060",
        "75234",
        "75247",
    ]
    search_center_lat: float = 32.882213
    search_center_lng: float = -96.954293
    search_radius_miles: float = 6.0
    price_cap: int = 1600

    # --- CORS ------------------------------------------------------------------
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
    ]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
