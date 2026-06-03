"""SQLAlchemy ORM models."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Property(Base):
    """A unified apartment-community record merged from all sources."""

    __tablename__ = "properties"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    source: Mapped[str] = mapped_column(String, index=True, default="curated")

    # Identity / location
    name: Mapped[str] = mapped_column(String, index=True)
    address: Mapped[str] = mapped_column(String, default="")
    city: Mapped[str] = mapped_column(String, default="Irving")
    state: Mapped[str] = mapped_column(String, default="TX")
    zip_code: Mapped[str] = mapped_column(String, default="", index=True)
    neighborhood: Mapped[str] = mapped_column(String, default="", index=True)
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)

    # Pricing & unit attributes
    rent_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    rent_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    beds_min: Mapped[float | None] = mapped_column(Float, nullable=True)
    beds_max: Mapped[float | None] = mapped_column(Float, nullable=True)
    baths_min: Mapped[float | None] = mapped_column(Float, nullable=True)
    sqft_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sqft_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    floorplans: Mapped[list] = mapped_column(JSON, default=list)

    # Qualitative attributes
    amenities: Mapped[list] = mapped_column(JSON, default=list)
    security_features: Mapped[list] = mapped_column(JSON, default=list)
    pet_policy: Mapped[str] = mapped_column(String, default="")
    rating: Mapped[float | None] = mapped_column(Float, nullable=True)
    review_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    image_url: Mapped[str] = mapped_column(String, default="")
    url: Mapped[str] = mapped_column(String, default="")
    phone: Mapped[str] = mapped_column(String, default="")
    notes: Mapped[str] = mapped_column(Text, default="")

    # Flags
    qualifies: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    is_shortlisted: Mapped[bool] = mapped_column(Boolean, default=False, index=True)

    # Commute (computed)
    commute_transit_min: Mapped[float | None] = mapped_column(Float, nullable=True)
    commute_drive_min: Mapped[float | None] = mapped_column(Float, nullable=True)
    walk_to_station_min: Mapped[float | None] = mapped_column(Float, nullable=True)
    nearest_station: Mapped[str] = mapped_column(String, default="")
    transit_detail: Mapped[dict] = mapped_column(JSON, default=dict)

    # Scores (computed, 0-100)
    safety_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    pest_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    match_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_breakdown: Mapped[dict] = mapped_column(JSON, default=dict)

    # Bookkeeping
    last_seen: Mapped[datetime] = mapped_column(DateTime, default=_utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=_utcnow)

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<Property {self.id} {self.name!r} rent={self.rent_min}>"
