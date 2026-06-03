import type { Filters, ListingsResponse, Meta, RefreshResponse } from './types'

const BASE = '/api'

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${res.statusText}${detail ? `: ${detail}` : ''}`)
  }
  return res.json() as Promise<T>
}

export function fetchMeta(): Promise<Meta> {
  return getJSON<Meta>(`${BASE}/meta`)
}

export function buildListingsQuery(filters: Filters): string {
  const p = new URLSearchParams()
  if (filters.search.trim()) p.set('search', filters.search.trim())
  if (filters.minRent > 0) p.set('min_rent', String(filters.minRent))
  if (filters.maxRent > 0) p.set('max_rent', String(filters.maxRent))
  for (const b of filters.beds) p.append('beds', String(b))
  for (const n of filters.neighborhoods) p.append('neighborhood', n)
  for (const s of filters.sources) p.append('source', s)
  for (const a of filters.amenities) p.append('amenity', a)
  if (filters.maxCommute > 0) p.set('max_commute', String(filters.maxCommute))
  if (filters.minSafety > 0) p.set('min_safety', String(filters.minSafety))
  if (filters.minPest > 0) p.set('min_pest', String(filters.minPest))
  p.set('qualifying_only', String(filters.qualifyingOnly))
  // "Only my shortlist" is a client-side favorites filter (see App), not a server param.
  p.set('limit', '300')
  return p.toString()
}

export function fetchListings(filters: Filters): Promise<ListingsResponse> {
  return getJSON<ListingsResponse>(`${BASE}/listings?${buildListingsQuery(filters)}`)
}

export async function refreshListings(opts: { live: boolean; scrape: boolean }): Promise<RefreshResponse> {
  const p = new URLSearchParams({ live: String(opts.live), scrape: String(opts.scrape) })
  const res = await fetch(`${BASE}/refresh?${p.toString()}`, { method: 'POST' })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${res.statusText}${detail ? `: ${detail}` : ''}`)
  }
  return res.json() as Promise<RefreshResponse>
}

export const exportCsvUrl = `${BASE}/export.csv`
