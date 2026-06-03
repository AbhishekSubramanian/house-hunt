import type { Property, SortKey, Weights } from './types'

const WEIGHT_KEYS: (keyof Weights)[] = ['commute', 'rent', 'safety', 'pest', 'rating']

/** Recompute the composite match score from component sub-scores and live weights. */
export function weightedMatch(p: Property, weights: Weights): number {
  const c = p.score_breakdown?.components
  if (!c) return p.match_score ?? 0
  let acc = 0
  let totalW = 0
  for (const k of WEIGHT_KEYS) {
    const v = c[k]
    const w = weights[k]
    if (v != null && w > 0) {
      acc += v * w
      totalW += w
    }
  }
  return totalW > 0 ? Math.round((acc / totalW) * 10) / 10 : 0
}

export function normalizeWeights(weights: Weights): Weights {
  const total = WEIGHT_KEYS.reduce((s, k) => s + (weights[k] || 0), 0) || 1
  return {
    commute: weights.commute / total,
    rent: weights.rent / total,
    safety: weights.safety / total,
    pest: weights.pest / total,
    rating: weights.rating / total,
  }
}

export function sortProperties(items: Property[], sort: SortKey, weights: Weights): Property[] {
  const arr = [...items]
  switch (sort) {
    case 'match':
      return arr.sort((a, b) => weightedMatch(b, weights) - weightedMatch(a, weights))
    case 'commute':
      return arr.sort((a, b) => num(a.commute_transit_min, Infinity) - num(b.commute_transit_min, Infinity))
    case 'rent':
      return arr.sort((a, b) => num(a.rent_min, Infinity) - num(b.rent_min, Infinity))
    case 'safety':
      return arr.sort((a, b) => num(b.safety_score, -1) - num(a.safety_score, -1))
    case 'pest':
      return arr.sort((a, b) => num(b.pest_score, -1) - num(a.pest_score, -1))
    case 'name':
      return arr.sort((a, b) => a.name.localeCompare(b.name))
    default:
      return arr
  }
}

function num(v: number | null | undefined, fallback: number): number {
  return v == null ? fallback : v
}
