import { Bug, Car, ExternalLink, Footprints, MapPin, Navigation, Phone, ShieldCheck, Star, TrainFront, X } from 'lucide-react'
import { formatBeds, formatCommute, formatRent, methodLabel, scoreColor } from '../lib/format'
import { weightedMatch } from '../lib/score'
import type { Meta, Property, Weights } from '../lib/types'
import { ScoreBar, ScoreDonut, Stat } from './primitives'

const COMPONENT_LABELS: { key: 'commute' | 'rent' | 'safety' | 'pest' | 'rating'; label: string }[] = [
  { key: 'commute', label: 'Commute' },
  { key: 'rent', label: 'Affordability' },
  { key: 'safety', label: 'Safety' },
  { key: 'pest', label: 'Pest-free' },
  { key: 'rating', label: 'Resident ratings' },
]

export function ListingDetail({
  p,
  meta,
  weights,
  favorite,
  onToggleFavorite,
  onClose,
}: {
  p: Property | null
  meta?: Meta
  weights: Weights
  favorite: boolean
  onToggleFavorite: () => void
  onClose: () => void
}) {
  if (!p) return null
  const match = weightedMatch(p, weights)
  const comp = p.score_breakdown?.components
  const detail = p.transit_detail || {}
  const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${p.address}, ${p.city}, ${p.state} ${p.zip_code}`,
  )}`

  return (
    <>
      <div className="fixed inset-0 z-[1200]" style={{ background: 'rgba(2,6,16,0.55)' }} onClick={onClose} />
      <aside
        className="fixed top-0 right-0 z-[1300] h-full w-full sm:w-[440px] overflow-y-auto fade-up"
        style={{ background: 'var(--surface)', borderLeft: '1px solid var(--border)', boxShadow: 'var(--shadow-lg)' }}
      >
        {/* Hero */}
        <div className="p-5" style={{ background: 'linear-gradient(160deg, var(--surface-2), var(--surface))' }}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[19px] font-extrabold leading-tight" style={{ color: 'var(--text)' }}>
                  {p.name}
                </h2>
                {p.is_shortlisted && <span className="chip chip-active" style={{ fontSize: 10 }}>Shortlisted</span>}
              </div>
              <div className="flex items-center gap-1 text-[13px] mt-1" style={{ color: 'var(--muted)' }}>
                <MapPin size={13} /> {p.address}, {p.city} {p.zip_code}
              </div>
              <div className="text-[12px] mt-0.5" style={{ color: 'var(--muted)' }}>
                {p.neighborhood} · source: {p.source}
              </div>
            </div>
            <button className="btn btn-ghost" style={{ padding: 7 }} onClick={onClose}>
              <X size={18} />
            </button>
          </div>

          <div className="flex items-center gap-4 mt-4">
            <ScoreDonut value={match} size={68} label="match" />
            <div className="flex-1">
              <div className="text-[22px] font-extrabold" style={{ color: 'var(--text)' }}>
                {formatRent(p.rent_min, p.rent_max)}
              </div>
              <div className="text-[13px]" style={{ color: 'var(--muted)' }}>
                {formatBeds(p.beds_min, p.beds_max)}
                {p.sqft_min ? ` · ${p.sqft_min}${p.sqft_max && p.sqft_max !== p.sqft_min ? `–${p.sqft_max}` : ''} sqft` : ''}
              </div>
            </div>
            <button
              className="btn"
              onClick={onToggleFavorite}
              style={favorite ? { borderColor: '#f5b30188', color: '#b8860b' } : undefined}
            >
              <Star size={16} fill={favorite ? '#f5b301' : 'none'} color={favorite ? '#f5b301' : 'currentColor'} />
            </button>
          </div>

          <div className="flex gap-2 mt-4">
            <a className="btn btn-primary flex-1 justify-center" href={dirUrl} target="_blank" rel="noreferrer">
              <Navigation size={15} /> Directions
            </a>
            {p.url && (
              <a className="btn flex-1 justify-center" href={p.url} target="_blank" rel="noreferrer">
                <ExternalLink size={15} /> Listing
              </a>
            )}
            {p.phone && (
              <a className="btn" href={`tel:${p.phone.replace(/[^0-9+]/g, '')}`} title={p.phone}>
                <Phone size={15} />
              </a>
            )}
          </div>
        </div>

        {/* Commute */}
        <div className="p-5" style={{ borderTop: '1px solid var(--border)' }}>
          <h3 className="panel-title mb-3">Commute to {meta?.office.label ?? 'the office'}</h3>
          <div className="grid grid-cols-2 gap-3">
            <Stat icon={<TrainFront size={17} />} label="Transit" value={formatCommute(p.commute_transit_min)} accent={scoreColor(p.score_breakdown?.components?.commute ?? null)} />
            <Stat icon={<Car size={17} />} label="Drive" value={formatCommute(p.commute_drive_min)} />
            <Stat icon={<Footprints size={17} />} label="Walk to stop" value={p.walk_to_station_min == null ? '—' : `${Math.round(p.walk_to_station_min)} min`} />
            <Stat icon={<MapPin size={17} />} label="Nearest stop" value={p.nearest_station || '—'} />
          </div>
          <div className="mt-3 text-[12px] px-3 py-2 rounded-lg" style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>
            {methodLabel(detail.method)}
            {detail.note ? ` — ${detail.note}` : ''}
          </div>
        </div>

        {/* Score breakdown */}
        <div className="p-5" style={{ borderTop: '1px solid var(--border)' }}>
          <h3 className="panel-title mb-3">Why this score</h3>
          <div className="space-y-3">
            {comp &&
              COMPONENT_LABELS.map((c) => (
                <ScoreBar key={c.key} label={`${c.label} · ${Math.round((weights[c.key] / totalWeight(weights)) * 100)}% weight`} value={comp[c.key]} />
              ))}
          </div>
        </div>

        {/* Safety + pest reasons */}
        <div className="p-5 grid grid-cols-1 gap-4" style={{ borderTop: '1px solid var(--border)' }}>
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-[13px] font-bold" style={{ color: 'var(--text)' }}>
              <ShieldCheck size={15} style={{ color: scoreColor(p.safety_score) }} /> Safety signals
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(p.score_breakdown?.safety_reasons ?? []).map((r) => (
                <span key={r} className="chip" style={{ fontSize: 11 }}>{r}</span>
              ))}
              {(p.security_features ?? []).map((r) => (
                <span key={r} className="chip" style={{ fontSize: 11 }}>{r}</span>
              ))}
              {!p.security_features?.length && !p.score_breakdown?.safety_reasons?.length && (
                <span className="text-[12px]" style={{ color: 'var(--muted)' }}>No listed security features.</span>
              )}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-[13px] font-bold" style={{ color: 'var(--text)' }}>
              <Bug size={15} style={{ color: scoreColor(p.pest_score) }} /> Pest assessment
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(p.score_breakdown?.pest_reasons ?? []).map((r) => (
                <span key={r} className="chip" style={{ fontSize: 11 }}>{r}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Amenities */}
        {p.amenities?.length > 0 && (
          <div className="p-5" style={{ borderTop: '1px solid var(--border)' }}>
            <h3 className="panel-title mb-3">Amenities</h3>
            <div className="flex flex-wrap gap-1.5">
              {p.amenities.map((a) => (
                <span key={a} className="chip" style={{ fontSize: 11 }}>{a}</span>
              ))}
            </div>
          </div>
        )}

        {(p.notes || p.pet_policy) && (
          <div className="p-5" style={{ borderTop: '1px solid var(--border)' }}>
            {p.notes && <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-soft)' }}>{p.notes}</p>}
            {p.pet_policy && <p className="text-[12px] mt-2" style={{ color: 'var(--muted)' }}>🐾 {p.pet_policy}</p>}
          </div>
        )}
      </aside>
    </>
  )
}

function totalWeight(w: Weights): number {
  return (w.commute + w.rent + w.safety + w.pest + w.rating) || 1
}
