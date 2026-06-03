"""Listing endpoints: filtered/paginated search, detail, GeoJSON and CSV export."""

from __future__ import annotations

import csv
import io

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Property
from ..schemas import ListingsResponse, PropertyOut

router = APIRouter(prefix="/api", tags=["listings"])

_SORT_KEYS = {
    "match": lambda p: p.match_score,
    "rent": lambda p: p.rent_min,
    "commute": lambda p: p.commute_transit_min,
    "rating": lambda p: p.rating,
    "safety": lambda p: p.safety_score,
    "pest": lambda p: p.pest_score,
    "name": lambda p: (p.name or "").lower(),
}


def _beds_match(p: Property, beds: list[int]) -> bool:
    if not beds:
        return True
    lo = p.beds_min if p.beds_min is not None else None
    hi = p.beds_max if p.beds_max is not None else None
    if lo is None and hi is None:
        return False
    lo = lo if lo is not None else hi
    hi = hi if hi is not None else lo
    for b in beds:
        target = 3.0 if b >= 3 else float(b)  # "3+" bucket
        if b >= 3 and hi >= 3:
            return True
        if lo <= target <= hi:
            return True
    return False


def _filter_and_sort(
    rows: list[Property],
    *,
    min_rent: int | None,
    max_rent: int | None,
    beds: list[int],
    neighborhoods: list[str],
    sources: list[str],
    amenities: list[str],
    max_commute: float | None,
    min_safety: float | None,
    min_pest: float | None,
    qualifying_only: bool,
    shortlisted_only: bool,
    search: str | None,
    sort: str,
    order: str,
) -> list[Property]:
    nb = {n.lower() for n in neighborhoods}
    src = {s.lower() for s in sources}
    am = {a.lower() for a in amenities}
    q = (search or "").strip().lower()

    out: list[Property] = []
    for p in rows:
        if qualifying_only and not p.qualifies:
            continue
        if shortlisted_only and not p.is_shortlisted:
            continue
        if min_rent is not None and (p.rent_min is None or p.rent_min < min_rent):
            continue
        if max_rent is not None and (p.rent_min is None or p.rent_min > max_rent):
            continue
        if not _beds_match(p, beds):
            continue
        if nb and (p.neighborhood or "").lower() not in nb:
            continue
        if src and not any(s in (p.source or "").lower() for s in src):
            continue
        if max_commute is not None and (p.commute_transit_min is None or p.commute_transit_min > max_commute):
            continue
        if min_safety is not None and (p.safety_score is None or p.safety_score < min_safety):
            continue
        if min_pest is not None and (p.pest_score is None or p.pest_score < min_pest):
            continue
        if am:
            have = {a.lower() for a in (p.amenities or [])}
            if not am.issubset(have):
                continue
        if q:
            hay = " ".join([p.name or "", p.address or "", p.neighborhood or ""]).lower()
            if q not in hay:
                continue
        out.append(p)

    key = _SORT_KEYS.get(sort, _SORT_KEYS["match"])
    reverse = order.lower() == "desc"
    # Keep rows with a value first (respecting direction); missing values trail.
    present = [p for p in out if key(p) is not None]
    missing = [p for p in out if key(p) is None]
    present.sort(key=key, reverse=reverse)
    return present + missing


@router.get("/listings", response_model=ListingsResponse)
def list_listings(
    db: Session = Depends(get_db),
    min_rent: int | None = Query(None),
    max_rent: int | None = Query(None),
    beds: list[int] = Query(default=[]),
    neighborhood: list[str] = Query(default=[]),
    source: list[str] = Query(default=[]),
    amenity: list[str] = Query(default=[]),
    max_commute: float | None = Query(None),
    min_safety: float | None = Query(None),
    min_pest: float | None = Query(None),
    qualifying_only: bool = Query(True),
    shortlisted_only: bool = Query(False),
    search: str | None = Query(None),
    sort: str = Query("match"),
    order: str = Query("desc"),
    limit: int = Query(60, ge=1, le=500),
    offset: int = Query(0, ge=0),
):
    rows = list(db.scalars(select(Property)).all())
    last_updated = max((p.last_seen for p in rows), default=None)
    filtered = _filter_and_sort(
        rows,
        min_rent=min_rent,
        max_rent=max_rent,
        beds=beds,
        neighborhoods=neighborhood,
        sources=source,
        amenities=amenity,
        max_commute=max_commute,
        min_safety=min_safety,
        min_pest=min_pest,
        qualifying_only=qualifying_only,
        shortlisted_only=shortlisted_only,
        search=search,
        sort=sort,
        order=order,
    )
    page = filtered[offset : offset + limit]
    return ListingsResponse(
        total=len(filtered),
        count=len(page),
        offset=offset,
        limit=limit,
        last_updated=last_updated,
        items=[PropertyOut.model_validate(p) for p in page],
    )


@router.get("/listings.geojson")
def listings_geojson(db: Session = Depends(get_db)):
    rows = db.scalars(select(Property)).all()
    features = [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [p.lng, p.lat]},
            "properties": {
                "id": p.id,
                "name": p.name,
                "rent_min": p.rent_min,
                "commute_transit_min": p.commute_transit_min,
                "match_score": p.match_score,
                "qualifies": p.qualifies,
                "is_shortlisted": p.is_shortlisted,
            },
        }
        for p in rows
    ]
    return JSONResponse({"type": "FeatureCollection", "features": features})


@router.get("/export.csv")
def export_csv(db: Session = Depends(get_db)):
    rows = db.scalars(select(Property)).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "id", "name", "address", "city", "zip", "neighborhood", "source",
            "rent_min", "rent_max", "beds_min", "beds_max", "qualifies",
            "commute_transit_min", "commute_drive_min", "walk_to_station_min",
            "nearest_station", "safety_score", "pest_score", "match_score", "url",
        ]
    )
    for p in rows:
        writer.writerow(
            [
                p.id, p.name, p.address, p.city, p.zip_code, p.neighborhood, p.source,
                p.rent_min, p.rent_max, p.beds_min, p.beds_max, p.qualifies,
                p.commute_transit_min, p.commute_drive_min, p.walk_to_station_min,
                p.nearest_station, p.safety_score, p.pest_score, p.match_score, p.url,
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=house_hunt_listings.csv"},
    )


@router.get("/listings/{listing_id}", response_model=PropertyOut)
def get_listing(listing_id: str, db: Session = Depends(get_db)):
    p = db.get(Property, listing_id)
    if not p:
        raise HTTPException(status_code=404, detail="Listing not found")
    return PropertyOut.model_validate(p)
