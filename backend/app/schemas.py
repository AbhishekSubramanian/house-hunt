"""Pydantic schemas for API request/response validation."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class FloorPlan(BaseModel):
    name: str = ""
    beds: float | None = None
    baths: float | None = None
    sqft: int | None = None
    rent: int | None = None
    available: bool = True


class PropertyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    source: str
    name: str
    address: str
    city: str
    state: str
    zip_code: str
    neighborhood: str
    lat: float
    lng: float

    rent_min: int | None
    rent_max: int | None
    beds_min: float | None
    beds_max: float | None
    baths_min: float | None
    sqft_min: int | None
    sqft_max: int | None
    floorplans: list[dict[str, Any]] = []

    amenities: list[str] = []
    security_features: list[str] = []
    pet_policy: str
    rating: float | None
    review_count: int | None
    image_url: str
    url: str
    phone: str
    notes: str

    qualifies: bool
    is_shortlisted: bool

    commute_transit_min: float | None
    commute_drive_min: float | None
    walk_to_station_min: float | None
    nearest_station: str
    transit_detail: dict[str, Any] = {}

    safety_score: float | None
    pest_score: float | None
    match_score: float | None
    score_breakdown: dict[str, Any] = {}

    last_seen: datetime


class ListingsResponse(BaseModel):
    total: int
    count: int
    offset: int
    limit: int
    last_updated: datetime | None
    items: list[PropertyOut]


class RangeMeta(BaseModel):
    min: float
    max: float


class MetaResponse(BaseModel):
    office: dict[str, Any]
    station: dict[str, Any]
    price_cap: int
    neighborhoods: list[str]
    amenities: list[str]
    security_features: list[str]
    sources: list[str]
    rent_range: RangeMeta
    commute_range: RangeMeta
    total_properties: int
    qualifying_properties: int
    last_updated: datetime | None
    rentcast_enabled: bool
    commute_engine: str
    default_weights: dict[str, float]


class RefreshResponse(BaseModel):
    status: str
    started_at: datetime
    finished_at: datetime
    duration_seconds: float
    sources_run: list[str]
    fetched: dict[str, int]
    added: int
    updated: int
    total_properties: int
    messages: list[str]
