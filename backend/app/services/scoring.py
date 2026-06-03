"""Transparent, explainable scoring for each property.

Every sub-score is on a 0-100 scale (higher is better) and ships with a short
list of human-readable reasons so the UI can explain *why* a number looks the
way it does.  The composite ``match_score`` is a weighted blend; the same
component scores are returned in ``score_breakdown`` so the frontend can
recompute the blend instantly when the user re-tunes the weights.
"""

from __future__ import annotations

from typing import Any

DEFAULT_WEIGHTS: dict[str, float] = {
    "commute": 0.40,
    "rent": 0.25,
    "safety": 0.15,
    "pest": 0.10,
    "rating": 0.10,
}

# Keyword -> (points, label) for the security heuristic.
_SECURITY_SIGNALS: list[tuple[tuple[str, ...], int, str]] = [
    (("gated", "gate access", "gated community"), 14, "Gated community"),
    (("controlled access", "key fob", "fob", "secured entry", "controlled-access"), 11, "Controlled access"),
    (("courtesy patrol", "courtesy officer", "patrol", "security guard", "on-site security"), 9, "On-site security/patrol"),
    (("camera", "cctv", "surveillance", "video monitoring"), 8, "Video surveillance"),
    (("gated parking", "gated garage", "controlled access parking"), 6, "Secured parking"),
    (("alarm", "intrusion"), 5, "Unit alarms"),
    (("well-lit", "well lit", "lighting"), 4, "Well-lit grounds"),
]

_PEST_NEGATIVE = (
    "roach",
    "roaches",
    "cockroach",
    "bug",
    "bugs",
    "infest",
    "infestation",
    "rodent",
    "mice",
    "mouse",
    "rats",
    "ants",
    "pest problem",
    "bed bug",
    "bedbug",
    "spiders",
)
_PEST_POSITIVE = (
    "pest control included",
    "monthly pest control",
    "pest free",
    "no pests",
    "very clean",
    "spotless",
    "well maintained",
    "well-maintained",
    "immaculate",
)


def _clamp(value: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, value))


def commute_score(transit_min: float | None) -> float:
    """100 at ~20 min, 50 at ~55 min, 0 at ~90 min door-to-door by transit."""
    if transit_min is None:
        return 0.0
    return round(_clamp(100.0 * (90.0 - transit_min) / 70.0), 1)


def rent_score(rent_min: int | None, cap: int = 1600) -> float:
    """100 at/under ~$900, 0 at the price cap."""
    if rent_min is None:
        return 50.0
    floor = 900.0
    return round(_clamp(100.0 * (cap - rent_min) / (cap - floor)), 1)


def rating_score(rating: float | None) -> float:
    if rating is None:
        return 55.0  # neutral prior when unknown
    return round(_clamp((rating / 5.0) * 100.0), 1)


def safety_score(security_features: list[str], amenities: list[str], rating: float | None) -> tuple[float, list[str]]:
    haystack = " ".join([*(security_features or []), *(amenities or [])]).lower()
    score = 52.0  # neutral baseline
    reasons: list[str] = []
    for keywords, points, label in _SECURITY_SIGNALS:
        if any(k in haystack for k in keywords):
            score += points
            reasons.append(label)
    if rating is not None:
        # Resident satisfaction nudges perceived safety a little.
        score += (rating - 3.5) * 4.0
        if rating >= 4.0:
            reasons.append("Strong resident ratings")
    if not reasons:
        reasons.append("No notable security features listed")
    return round(_clamp(score), 1), reasons


def pest_score(reviews_text: str, provided: float | None = None) -> tuple[float, list[str]]:
    """Derive a 0-100 pest-freeness score from review/notes text signals."""
    reasons: list[str] = []
    if provided is not None:
        return round(_clamp(provided), 1), ["Curated pest assessment"]
    text = (reviews_text or "").lower()
    if not text:
        return 65.0, ["No pest signals found in reviews (neutral)"]
    score = 72.0
    negatives = sum(text.count(k) for k in _PEST_NEGATIVE)
    positives = sum(text.count(k) for k in _PEST_POSITIVE)
    if negatives:
        score -= min(45.0, negatives * 9.0)
        reasons.append(f"{negatives} pest-related mention(s) in reviews")
    if positives:
        score += min(20.0, positives * 7.0)
        reasons.append("Cleanliness / pest-control mentions")
    if not reasons:
        reasons.append("No pest signals found in reviews (neutral)")
    return round(_clamp(score), 1), reasons


def weighted_match(components: dict[str, float], weights: dict[str, float] | None = None) -> float:
    weights = weights or DEFAULT_WEIGHTS
    total_w = 0.0
    acc = 0.0
    for key, w in weights.items():
        if key in components and components[key] is not None:
            acc += components[key] * w
            total_w += w
    if total_w == 0:
        return 0.0
    return round(acc / total_w, 1)


def compute_scores(prop: dict[str, Any], cap: int = 1600) -> dict[str, Any]:
    """Compute all sub-scores + composite match score for a property dict."""
    c = commute_score(prop.get("commute_transit_min"))
    r = rent_score(prop.get("rent_min"), cap=cap)
    s, s_reasons = safety_score(
        prop.get("security_features") or [], prop.get("amenities") or [], prop.get("rating")
    )
    review_text = " ".join(
        str(x) for x in [prop.get("notes", ""), " ".join(prop.get("reviews", []) or [])]
    )
    p, p_reasons = pest_score(review_text, prop.get("pest_score"))
    rat = rating_score(prop.get("rating"))

    components = {"commute": c, "rent": r, "safety": s, "pest": p, "rating": rat}
    match = weighted_match(components)

    return {
        "safety_score": s,
        "pest_score": p,
        "match_score": match,
        "score_breakdown": {
            "components": components,
            "weights": DEFAULT_WEIGHTS,
            "safety_reasons": s_reasons,
            "pest_reasons": p_reasons,
        },
    }
