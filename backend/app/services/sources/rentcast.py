"""RentCast live listings source (optional, key-gated).

Activates only when ``RENTCAST_API_KEY`` is configured.  Uses the
``/listings/rental/long-term`` endpoint with a circular search around the
office.  The free tier allows 50 calls/month, so we make at most one request per
refresh and cap the result set.
"""

from __future__ import annotations

import httpx

from ...config import settings

_AMENITY_HINTS = {
    "Pool": "pool",
    "Fitness Center": "fitness center",
    "Gated": "gated",
    "Garage": "garage",
    "Dishwasher": "dishwasher",
    "Washer/Dryer": "in-unit laundry",
}


def is_enabled() -> bool:
    return bool(settings.rentcast_api_key.strip())


def _normalize(rec: dict) -> dict | None:
    lat = rec.get("latitude")
    lng = rec.get("longitude")
    price = rec.get("price")
    addr = rec.get("formattedAddress") or rec.get("addressLine1") or ""
    name = rec.get("addressLine1") or addr or "RentCast listing"
    beds = rec.get("bedrooms")
    baths = rec.get("bathrooms")
    sqft = rec.get("squareFootage")
    if lat is None or lng is None:
        return None
    return {
        "source": "rentcast",
        "name": name,
        "address": addr,
        "city": rec.get("city", ""),
        "state": rec.get("state", "TX"),
        "zip_code": str(rec.get("zipCode", "")),
        "neighborhood": rec.get("county", ""),
        "lat": float(lat),
        "lng": float(lng),
        "rent_min": int(price) if price else None,
        "rent_max": int(price) if price else None,
        "beds_min": float(beds) if beds is not None else None,
        "beds_max": float(beds) if beds is not None else None,
        "baths_min": float(baths) if baths is not None else None,
        "sqft_min": int(sqft) if sqft else None,
        "sqft_max": int(sqft) if sqft else None,
        "floorplans": [],
        "amenities": [],
        "security_features": [],
        "pet_policy": "",
        "rating": None,
        "review_count": None,
        "image_url": "",
        "url": "",
        "phone": "",
        "notes": f"Live RentCast listing ({rec.get('propertyType', 'rental')}).",
        "property_type": rec.get("propertyType", ""),
    }


def fetch() -> tuple[list[dict], list[str]]:
    messages: list[str] = []
    if not is_enabled():
        messages.append("rentcast: disabled (no API key)")
        return [], messages

    url = f"{settings.rentcast_base_url}/listings/rental/long-term"
    params = {
        "latitude": settings.search_center_lat,
        "longitude": settings.search_center_lng,
        "radius": settings.search_radius_miles,
        "status": "Active",
        "limit": 200,
    }
    headers = {"Accept": "application/json", "X-Api-Key": settings.rentcast_api_key.strip()}
    try:
        with httpx.Client(timeout=30.0, headers=headers) as client:
            resp = client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:  # noqa: BLE001
        messages.append(f"rentcast: request failed ({exc})")
        return [], messages

    records = data if isinstance(data, list) else data.get("listings", data.get("data", []))
    out: list[dict] = []
    for rec in records or []:
        norm = _normalize(rec)
        if norm and norm["rent_min"] and norm["rent_min"] <= settings.price_cap * 1.25:
            out.append(norm)
    messages.append(f"rentcast: {len(out)} listings under cap")
    return out, messages
