"""Ingest pipeline: gather sources -> dedup/merge -> geocode -> commute -> score -> upsert."""

from __future__ import annotations

import re
import time
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Property
from . import scoring
from .commute.commute_engine import get_commute_engine
from .geocode import geocode
from .sources import curated, rentcast, scraper

_SLUG_RE = re.compile(r"[^a-z0-9]+")

_NUMERIC_FIELDS = ("rent_min", "rent_max", "beds_min", "beds_max", "baths_min", "sqft_min", "sqft_max")
_LIST_FIELDS = ("floorplans", "amenities", "security_features")
_STR_FIELDS = (
    "name",
    "address",
    "city",
    "state",
    "zip_code",
    "neighborhood",
    "pet_policy",
    "image_url",
    "url",
    "phone",
    "notes",
)


def _slug(text: str) -> str:
    return _SLUG_RE.sub("-", (text or "").lower()).strip("-")


def canonical_id(item: dict) -> str:
    name = (item.get("name") or "").strip()
    zip_code = (item.get("zip_code") or "").strip()
    if name and not name[0].isdigit():
        base = _slug(name)
    else:
        base = _slug(item.get("address") or name)
        if zip_code:
            base = f"{base}-{zip_code}"
    return base or "listing"


def _coerce(item: dict) -> dict:
    out: dict = {}
    for f in _STR_FIELDS:
        out[f] = (item.get(f) or "").strip() if isinstance(item.get(f), str) else (item.get(f) or "")
    for f in _NUMERIC_FIELDS:
        val = item.get(f)
        out[f] = val if isinstance(val, (int, float)) else None
    for f in _LIST_FIELDS:
        val = item.get(f)
        out[f] = list(val) if isinstance(val, list) else []
    out["lat"] = item.get("lat")
    out["lng"] = item.get("lng")
    out["rating"] = item.get("rating")
    out["review_count"] = item.get("review_count")
    out["source"] = item.get("source", "curated")
    out["is_shortlisted"] = bool(item.get("is_shortlisted", False))
    out["pest_score_override"] = item.get("pest_score")
    out["reviews"] = item.get("reviews") or []
    if not out["city"]:
        out["city"] = "Irving"
    if not out["state"]:
        out["state"] = "TX"
    return out


def _merge(base: dict, extra: dict) -> dict:
    """Fill gaps in ``base`` (higher priority) with values from ``extra``."""
    for f in _STR_FIELDS:
        if not base.get(f) and extra.get(f):
            base[f] = extra[f]
    for f in _NUMERIC_FIELDS + ("lat", "lng", "rating", "review_count", "pest_score_override"):
        if base.get(f) in (None, "") and extra.get(f) not in (None, ""):
            base[f] = extra[f]
    for f in _LIST_FIELDS:
        if not base.get(f) and extra.get(f):
            base[f] = extra[f]
    base["is_shortlisted"] = base.get("is_shortlisted") or extra.get("is_shortlisted")
    if extra.get("reviews"):
        base["reviews"] = list(base.get("reviews") or []) + list(extra["reviews"])
    # Track which sources contributed.
    srcs = set(base.get("_sources", [base.get("source")]))
    srcs.add(extra.get("source"))
    base["_sources"] = sorted(s for s in srcs if s)
    return base


def run_pipeline(db: Session, run_live: bool = True, run_scrape: bool = True) -> dict:
    started = datetime.now(timezone.utc)
    t0 = time.time()
    messages: list[str] = []
    fetched: dict[str, int] = {}

    # 1. Gather from all sources (curated is the priority baseline).
    curated_items, msg = curated.fetch()
    messages += msg
    fetched["curated"] = len(curated_items)

    live_items: list[dict] = []
    if run_live:
        live_items, msg = rentcast.fetch()
        messages += msg
        fetched["rentcast"] = len(live_items)

    scraped_items: list[dict] = []
    if run_scrape:
        scraped_items, msg = scraper.fetch()
        messages += msg
        fetched["scraped"] = len(scraped_items)

    # 2. Merge by canonical id, curated winning on conflicts.
    merged: dict[str, dict] = {}
    for item in [*curated_items, *live_items, *scraped_items]:
        coerced = _coerce(item)
        cid = canonical_id(coerced)
        if cid in merged:
            merged[cid] = _merge(merged[cid], coerced)
        else:
            coerced["_sources"] = [coerced["source"]]
            merged[cid] = coerced

    engine = get_commute_engine()
    added = 0
    updated = 0

    # 3. Resolve each property and upsert.
    for cid, prop in merged.items():
        if prop.get("lat") is None or prop.get("lng") is None:
            query = ", ".join(p for p in [prop.get("address"), prop.get("city"), prop.get("state"), prop.get("zip_code")] if p)
            coords = geocode(query) if query else None
            if coords:
                prop["lat"], prop["lng"] = coords
        if prop.get("lat") is None or prop.get("lng") is None:
            messages.append(f"skipped (no coordinates): {prop.get('name')}")
            continue

        commute = engine.compute(prop["lat"], prop["lng"])
        score_input = {**prop, "commute_transit_min": commute["commute_transit_min"], "pest_score": prop.get("pest_score_override")}
        scores = scoring.compute_scores(score_input, cap=settings.price_cap)

        rent_min = prop.get("rent_min")
        qualifies = bool((rent_min is not None and rent_min <= settings.price_cap) or prop.get("is_shortlisted"))
        sources_label = "+".join(prop.get("_sources", [prop["source"]]))

        existing = db.get(Property, cid)
        now = datetime.now(timezone.utc)
        fields = dict(
            source=sources_label,
            name=prop["name"],
            address=prop["address"],
            city=prop["city"],
            state=prop["state"],
            zip_code=prop["zip_code"],
            neighborhood=prop["neighborhood"],
            lat=prop["lat"],
            lng=prop["lng"],
            rent_min=prop.get("rent_min"),
            rent_max=prop.get("rent_max") or prop.get("rent_min"),
            beds_min=prop.get("beds_min"),
            beds_max=prop.get("beds_max"),
            baths_min=prop.get("baths_min"),
            sqft_min=prop.get("sqft_min"),
            sqft_max=prop.get("sqft_max"),
            floorplans=prop.get("floorplans") or [],
            amenities=prop.get("amenities") or [],
            security_features=prop.get("security_features") or [],
            pet_policy=prop.get("pet_policy", ""),
            rating=prop.get("rating"),
            review_count=prop.get("review_count"),
            image_url=prop.get("image_url", ""),
            url=prop.get("url", ""),
            phone=prop.get("phone", ""),
            notes=prop.get("notes", ""),
            qualifies=qualifies,
            is_shortlisted=bool(prop.get("is_shortlisted")),
            commute_transit_min=commute["commute_transit_min"],
            commute_drive_min=commute["commute_drive_min"],
            walk_to_station_min=commute["walk_to_station_min"],
            nearest_station=commute["nearest_station"],
            transit_detail=commute["transit_detail"],
            safety_score=scores["safety_score"],
            pest_score=scores["pest_score"],
            match_score=scores["match_score"],
            score_breakdown=scores["score_breakdown"],
            last_seen=now,
        )

        if existing:
            for k, v in fields.items():
                setattr(existing, k, v)
            updated += 1
        else:
            db.add(Property(id=cid, created_at=now, **fields))
            added += 1

    db.commit()
    total = db.scalar(select(func.count()).select_from(Property)) or 0
    finished = datetime.now(timezone.utc)
    return {
        "status": "ok",
        "started_at": started,
        "finished_at": finished,
        "duration_seconds": round(time.time() - t0, 2),
        "sources_run": [s for s, on in [("curated", True), ("rentcast", run_live), ("scraped", run_scrape)] if on],
        "fetched": fetched,
        "added": added,
        "updated": updated,
        "total_properties": int(total),
        "messages": messages,
    }
