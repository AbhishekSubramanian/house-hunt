/**
 * Turns structured Property data into the prose + comparisons the experimental
 * surface needs: narrative blurbs (rich text for pretext to typeset), commute
 * time-bands, and honest trade-offs vs. alternatives.
 */
import { formatBeds, formatRent } from '../lib/format'
import { weightedMatch } from '../lib/score'
import type { Property, Weights } from '../lib/types'

function money(n: number | null): string {
  return n == null ? '' : `$${Math.round(n).toLocaleString('en-US')}`
}

/** A flowing paragraph describing a home — the body text for the canvas spread / cards. */
export function narrative(p: Property): string {
  const parts: string[] = []
  const rent = formatRent(p.rent_min, p.rent_max)
  const beds = formatBeds(p.beds_min, p.beds_max).toLowerCase()
  parts.push(
    `${p.name} sits in ${p.neighborhood}, with ${beds} homes from ${rent}.`,
  )

  if (p.commute_transit_min != null) {
    const stop = p.nearest_station ? ` via ${p.nearest_station}` : ''
    parts.push(
      `The door-to-door transit commute runs about ${Math.round(p.commute_transit_min)} minutes${stop} — roughly ${Math.round(p.commute_drive_min ?? p.commute_transit_min)} by car.`,
    )
  } else if (p.commute_drive_min != null) {
    parts.push(`It's about a ${Math.round(p.commute_drive_min)}-minute drive to the office.`)
  }

  const sec = (p.security_features ?? []).slice(0, 2).join(' and ')
  if (sec) parts.push(`Security leans on ${sec.toLowerCase()}.`)

  if (p.safety_score != null || p.pest_score != null) {
    const bits: string[] = []
    if (p.safety_score != null) bits.push(`a safety read of ${Math.round(p.safety_score)}`)
    if (p.pest_score != null) bits.push(`a pest-free prior of ${Math.round(p.pest_score)}`)
    if (bits.length) parts.push(`Our model gives it ${bits.join(' and ')} out of 100.`)
  }

  if (p.notes && p.notes.trim()) parts.push(p.notes.trim())

  return parts.join(' ')
}

export type BandKey = 'fast' | 'mid' | 'slow' | 'unknown'

export interface Band {
  key: BandKey
  label: string
  blurb: string
}

export const BANDS: Band[] = [
  { key: 'fast', label: 'Under 45 min', blurb: 'A genuinely easy transit day.' },
  { key: 'mid', label: '45 – 55 min', blurb: 'A fair, typical suburban commute.' },
  { key: 'slow', label: '55 min and up', blurb: 'You will feel this one daily.' },
  { key: 'unknown', label: 'Commute not modeled', blurb: 'Transit time unavailable for these.' },
]

export function bandOf(p: Property): BandKey {
  const m = p.commute_transit_min
  if (m == null) return 'unknown'
  if (m < 45) return 'fast'
  if (m <= 55) return 'mid'
  return 'slow'
}

/** Group properties into commute bands, preserving input order within each band. */
export function groupByBand(items: Property[]): { band: Band; items: Property[] }[] {
  return BANDS.map((band) => ({ band, items: items.filter((p) => bandOf(p) === band.key) })).filter(
    (g) => g.items.length > 0,
  )
}

export interface Tradeoff {
  other: Property
  /** Human phrases like "+$120/mo", "−8 min commute", "+6 safety". */
  deltas: { label: string; good: boolean }[]
  summary: string
}

function deltaPhrase(value: number, unit: string, higherIsBetter: boolean): { label: string; good: boolean } {
  const rounded = Math.round(value)
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '±'
  const mag = Math.abs(rounded)
  const good = rounded === 0 ? true : higherIsBetter ? rounded > 0 : rounded < 0
  return { label: `${sign}${mag}${unit}`, good }
}

/**
 * Honest "what you give up" comparison of `p` against its closest alternatives
 * (top peers by match, excluding itself). Positive rent delta = the alternative
 * costs more; negative commute delta = the alternative is faster, etc.
 */
export function tradeoffs(p: Property, pool: Property[], weights: Weights, limit = 3): Tradeoff[] {
  const peers = pool
    .filter((o) => o.id !== p.id)
    .sort((a, b) => weightedMatch(b, weights) - weightedMatch(a, weights))
    .slice(0, limit)

  return peers.map((other) => {
    const deltas: { label: string; good: boolean }[] = []

    if (p.rent_min != null && other.rent_min != null) {
      // From p's perspective: how much MORE does the alternative cost?
      const d = other.rent_min - p.rent_min
      deltas.push({ ...deltaPhrase(d, '/mo', false), label: `${d >= 0 ? '+' : '−'}${money(Math.abs(d))}/mo` })
    }
    if (p.commute_transit_min != null && other.commute_transit_min != null) {
      deltas.push(deltaPhrase(other.commute_transit_min - p.commute_transit_min, ' min', false))
    }
    if (p.safety_score != null && other.safety_score != null) {
      deltas.push(deltaPhrase(other.safety_score - p.safety_score, ' safety', true))
    }

    const summary = `vs ${other.name}`
    return { other, deltas, summary }
  })
}
