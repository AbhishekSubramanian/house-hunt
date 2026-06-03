export function formatRent(min: number | null, max: number | null): string {
  if (min == null && max == null) return 'Call for pricing'
  if (min != null && max != null && min !== max) return `$${fmt(min)} – $${fmt(max)}`
  const v = (min ?? max) as number
  return `$${fmt(v)}`
}

export function formatBeds(min: number | null, max: number | null): string {
  const label = (b: number) => (b === 0 ? 'Studio' : `${b} bd`)
  if (min == null && max == null) return '—'
  if (min != null && max != null && min !== max) {
    return `${min === 0 ? 'Studio' : min} – ${label(max)}`
  }
  return label((min ?? max) as number)
}

export function formatCommute(min: number | null): string {
  if (min == null) return '—'
  return `${Math.round(min)} min`
}

function fmt(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

/** 0 (poor) → 100 (great) mapped to a red→amber→green hue. */
export function scoreColor(score: number | null | undefined): string {
  if (score == null) return 'hsl(215 12% 55%)'
  const s = Math.max(0, Math.min(100, score))
  const hue = (s / 100) * 145 // 0 red → 145 green
  return `hsl(${hue.toFixed(0)} 68% 45%)`
}

/** Lower commute is better; convert to a 0–100 goodness for coloring. */
export function commuteGoodness(min: number | null | undefined): number {
  if (min == null) return 50
  return Math.max(0, Math.min(100, ((75 - min) / 55) * 100))
}

export function methodLabel(method?: string): string {
  switch (method) {
    case 'gtfs_csa':
      return 'DART schedule routing'
    case 'gtfs_csa_far':
      return 'DART routing (long access walk)'
    case 'estimate_capped':
      return 'Estimated from driving (limited transit)'
    case 'estimate_fallback':
      return 'Estimated from driving distance'
    default:
      return 'Transit estimate'
  }
}

export function relativeTime(iso: string | null): string {
  if (!iso) return 'never'
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return 'unknown'
  const diff = Date.now() - then
  const mins = Math.round(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs} hr ago`
  const days = Math.round(hrs / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

export function initials(name: string): string {
  const words = name.replace(/^The\s+/i, '').split(/\s+/).filter(Boolean)
  return (words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')
}
