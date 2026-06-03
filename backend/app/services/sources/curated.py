"""Curated baseline source.

Loads the hand-verified dataset of real complexes near the Verizon office.
This is the source of truth that guarantees the app works fully offline, and it
includes (and stars) the user's shortlisted properties.
"""

from __future__ import annotations

import json

from ...config import DATA_DIR

CURATED_FILE = DATA_DIR / "curated_listings.json"


def fetch() -> tuple[list[dict], list[str]]:
    messages: list[str] = []
    if not CURATED_FILE.exists():
        messages.append("curated_listings.json not found")
        return [], messages
    try:
        raw = json.loads(CURATED_FILE.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as exc:
        messages.append(f"Failed to read curated dataset: {exc}")
        return [], messages

    items = raw.get("properties", raw) if isinstance(raw, dict) else raw
    out: list[dict] = []
    for item in items:
        item = dict(item)
        item.setdefault("source", "curated")
        out.append(item)
    messages.append(f"curated: {len(out)} properties")
    return out, messages
