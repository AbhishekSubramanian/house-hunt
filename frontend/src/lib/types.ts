export interface ScoreComponents {
  commute: number
  rent: number
  safety: number
  pest: number
  rating: number
}

export interface ScoreBreakdown {
  components: ScoreComponents
  weights: Weights
  safety_reasons?: string[]
  pest_reasons?: string[]
}

export interface TransitDetail {
  method?: string
  drive_distance_km?: number
  transit_leg_min?: number
  note?: string
  raw_csa_min?: number
}

export interface Property {
  id: string
  source: string
  name: string
  address: string
  city: string
  state: string
  zip_code: string
  neighborhood: string
  lat: number
  lng: number
  rent_min: number | null
  rent_max: number | null
  beds_min: number | null
  beds_max: number | null
  baths_min: number | null
  sqft_min: number | null
  sqft_max: number | null
  floorplans: Record<string, unknown>[]
  amenities: string[]
  security_features: string[]
  pet_policy: string
  rating: number | null
  review_count: number | null
  image_url: string
  url: string
  phone: string
  notes: string
  qualifies: boolean
  is_shortlisted: boolean
  commute_transit_min: number | null
  commute_drive_min: number | null
  walk_to_station_min: number | null
  nearest_station: string
  transit_detail: TransitDetail
  safety_score: number | null
  pest_score: number | null
  match_score: number | null
  score_breakdown: ScoreBreakdown
  last_seen: string
}

export interface ListingsResponse {
  total: number
  count: number
  offset: number
  limit: number
  last_updated: string | null
  items: Property[]
}

export interface RangeMeta {
  min: number
  max: number
}

export interface GeoPoint {
  lat: number
  lng: number
  label: string
}

export interface Meta {
  office: GeoPoint
  station: GeoPoint
  price_cap: number
  neighborhoods: string[]
  amenities: string[]
  security_features: string[]
  sources: string[]
  rent_range: RangeMeta
  commute_range: RangeMeta
  total_properties: number
  qualifying_properties: number
  last_updated: string | null
  rentcast_enabled: boolean
  commute_engine: string
  default_weights: Weights
}

export interface RefreshResponse {
  status: string
  started_at: string
  finished_at: string
  duration_seconds: number
  sources_run: string[]
  fetched: Record<string, number>
  added: number
  updated: number
  total_properties: number
  messages: string[]
}

export type Weights = {
  commute: number
  rent: number
  safety: number
  pest: number
  rating: number
}

export type SortKey = 'match' | 'commute' | 'rent' | 'safety' | 'pest' | 'name'

export interface Filters {
  search: string
  minRent: number
  maxRent: number
  beds: number[]
  neighborhoods: string[]
  sources: string[]
  amenities: string[]
  maxCommute: number
  minSafety: number
  minPest: number
  qualifyingOnly: boolean
  shortlistedOnly: boolean
}
