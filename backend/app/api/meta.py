"""Metadata endpoint powering the filter UI (ranges, facets, status)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import Property
from ..schemas import MetaResponse, RangeMeta
from ..services import scoring
from ..services.commute.commute_engine import get_commute_engine
from ..services.sources import rentcast

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/meta", response_model=MetaResponse)
def get_meta(db: Session = Depends(get_db)):
    rows = list(db.scalars(select(Property)).all())

    neighborhoods = sorted({p.neighborhood for p in rows if p.neighborhood})
    amenities = sorted({a for p in rows for a in (p.amenities or [])})
    security = sorted({s for p in rows for s in (p.security_features or [])})
    sources = sorted({part for p in rows for part in (p.source or "").split("+") if part})

    rents = [p.rent_min for p in rows if p.rent_min is not None]
    commutes = [p.commute_transit_min for p in rows if p.commute_transit_min is not None]
    last_updated = max((p.last_seen for p in rows), default=None)
    qualifying = sum(1 for p in rows if p.qualifies)

    return MetaResponse(
        office={"lat": settings.office_lat, "lng": settings.office_lng, "label": settings.office_label},
        station={"lat": settings.station_lat, "lng": settings.station_lng, "label": settings.station_label},
        price_cap=settings.price_cap,
        neighborhoods=neighborhoods,
        amenities=amenities,
        security_features=security,
        sources=sources,
        rent_range=RangeMeta(min=min(rents) if rents else 0, max=max(rents) if rents else settings.price_cap),
        commute_range=RangeMeta(min=min(commutes) if commutes else 0, max=max(commutes) if commutes else 90),
        total_properties=len(rows),
        qualifying_properties=qualifying,
        last_updated=last_updated,
        rentcast_enabled=rentcast.is_enabled(),
        commute_engine=get_commute_engine().method,
        default_weights=scoring.DEFAULT_WEIGHTS,
    )
