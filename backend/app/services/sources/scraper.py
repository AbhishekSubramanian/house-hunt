"""Best-effort scraper for apartments.com search pages.

IMPORTANT: large listing sites employ aggressive bot protection (Cloudflare,
captchas, IP throttling).  This scraper is intentionally defensive: it uses
realistic headers, polite delays, parses whatever structured data it can find
(placard data attributes + JSON-LD), and *fails soft* - on any block or parse
error it returns an empty list with an explanatory message so the pipeline keeps
working from curated + live data.
"""

from __future__ import annotations

import json
import re
import time

import httpx
from bs4 import BeautifulSoup

from ...config import settings

_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

_PRICE_RE = re.compile(r"\$\s*([\d,]+)")
_BED_RE = re.compile(r"(\d+(?:\.\d+)?)")


def _parse_money_range(text: str) -> tuple[int | None, int | None]:
    if not text:
        return None, None
    nums = [int(m.replace(",", "")) for m in _PRICE_RE.findall(text)]
    if not nums:
        return None, None
    return min(nums), max(nums)


def _parse_beds(text: str) -> tuple[float | None, float | None]:
    if not text:
        return None, None
    if "studio" in text.lower():
        lo = 0.0
    else:
        lo = None
    nums = [float(m) for m in _BED_RE.findall(text)]
    if not nums:
        return (0.0, 0.0) if lo == 0.0 else (None, None)
    lo_val = 0.0 if lo == 0.0 else min(nums)
    return lo_val, max(nums)


def _from_placards(soup: BeautifulSoup) -> list[dict]:
    out: list[dict] = []
    placards = soup.select("article.placard, li.mortar-wrapper article, div.placard")
    for p in placards:
        url = p.get("data-url") or ""
        name = (p.get("aria-label") or "").strip()
        if not name:
            title = p.select_one(".property-title, .js-placardTitle, .title")
            name = title.get_text(strip=True) if title else ""
        addr_el = p.select_one(".property-address, .property-addy")
        address = addr_el.get_text(strip=True) if addr_el else ""
        price_el = p.select_one(".property-pricing, .price-range, .property-rents")
        price_text = price_el.get_text(strip=True) if price_el else ""
        beds_el = p.select_one(".property-beds, .bed-range")
        beds_text = beds_el.get_text(strip=True) if beds_el else ""

        lat = p.get("data-latitude")
        lng = p.get("data-longitude")
        rent_min, rent_max = _parse_money_range(price_text)
        beds_min, beds_max = _parse_beds(beds_text)

        if not name and not address:
            continue
        out.append(
            {
                "source": "scraped",
                "name": name or address,
                "address": address,
                "city": "Irving",
                "state": "TX",
                "zip_code": "",
                "neighborhood": "",
                "lat": float(lat) if lat else None,
                "lng": float(lng) if lng else None,
                "rent_min": rent_min,
                "rent_max": rent_max,
                "beds_min": beds_min,
                "beds_max": beds_max,
                "baths_min": None,
                "sqft_min": None,
                "sqft_max": None,
                "floorplans": [],
                "amenities": [],
                "security_features": [],
                "pet_policy": "",
                "rating": None,
                "review_count": None,
                "image_url": "",
                "url": url,
                "phone": "",
                "notes": "Scraped from apartments.com search results.",
            }
        )
    return out


def _from_jsonld(soup: BeautifulSoup) -> list[dict]:
    out: list[dict] = []
    for tag in soup.find_all("script", {"type": "application/ld+json"}):
        try:
            data = json.loads(tag.string or "{}")
        except (json.JSONDecodeError, TypeError):
            continue
        blocks = data if isinstance(data, list) else [data]
        for block in blocks:
            about = block.get("about") if isinstance(block, dict) else None
            if not isinstance(about, list):
                continue
            for entry in about:
                if not isinstance(entry, dict):
                    continue
                name = entry.get("name")
                if not name:
                    continue
                geo = entry.get("geo") or {}
                out.append(
                    {
                        "source": "scraped",
                        "name": name,
                        "address": "",
                        "city": "Irving",
                        "state": "TX",
                        "zip_code": "",
                        "neighborhood": "",
                        "lat": float(geo["latitude"]) if geo.get("latitude") else None,
                        "lng": float(geo["longitude"]) if geo.get("longitude") else None,
                        "rent_min": None,
                        "rent_max": None,
                        "beds_min": None,
                        "beds_max": None,
                        "baths_min": None,
                        "sqft_min": None,
                        "sqft_max": None,
                        "floorplans": [],
                        "amenities": [],
                        "security_features": [],
                        "pet_policy": "",
                        "rating": None,
                        "review_count": None,
                        "image_url": entry.get("image", ""),
                        "url": entry.get("url", ""),
                        "phone": "",
                        "notes": "Scraped (JSON-LD) from apartments.com.",
                    }
                )
    return out


def fetch(max_zips: int = 3) -> tuple[list[dict], list[str]]:
    messages: list[str] = []
    collected: list[dict] = []
    blocked = 0
    for zip_code in settings.search_zips[:max_zips]:
        url = f"https://www.apartments.com/irving-tx-{zip_code}/"
        try:
            with httpx.Client(timeout=20.0, headers=_HEADERS, follow_redirects=True) as client:
                resp = client.get(url)
            if resp.status_code in (403, 429) or "captcha" in resp.text.lower():
                blocked += 1
                continue
            resp.raise_for_status()
            soup = BeautifulSoup(resp.text, "html.parser")
            items = _from_placards(soup) or _from_jsonld(soup)
            for it in items:
                it["zip_code"] = it["zip_code"] or zip_code
            collected.extend(items)
        except Exception as exc:  # noqa: BLE001
            messages.append(f"scraper: {zip_code} failed ({type(exc).__name__})")
        time.sleep(1.5)  # be polite between requests

    if blocked:
        messages.append(f"scraper: {blocked} page(s) blocked by bot protection")
    messages.append(f"scraper: collected {len(collected)} raw listings")
    return collected, messages
