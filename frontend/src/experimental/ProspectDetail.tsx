import { ArrowLeftRight, Bug, Car, ExternalLink, Footprints, MapPin, Navigation, Phone, ShieldCheck, Sparkles, Star, TrainFront, X } from 'lucide-react'
import { formatBeds, formatCommute, formatRent, methodLabel, scoreColor } from '../lib/format'
import { weightedMatch } from '../lib/score'
import type { Meta, Property, Weights } from '../lib/types'
import { ScoreBar, ScoreDonut, Stat } from '../components/primitives'
import { tradeoffs } from './narrative'

const COMPONENT_LABELS: { key: keyof Weights; label: string }[] = [
  { key: 'commute', label: 'Commute' },
  { key: 'rent', label: 'Affordability' },
  { key: 'safety', label: 'Safety' },
  { key: 'pest', label: 'Pest-free' },
  { key: 'rating', label: 'Resident ratings' },
]

/**
 * The experimental detail drawer. Beyond the classic breakdown it adds the two
 * differentiators: a TRADE-OFF explorer ("what you give up vs. alternatives")
 * and a TRANSPARENCY layer that names how every number was computed.
 */
export function ProspectDetail({
  p,
  pool,
  meta,
  weights,
  favorite,
  onToggleFavorite,
  onSelect,
  onClose,
}: {
  p: Property | null
  pool: Property[]
  meta?: Meta
  weights: Weights
  favorite: boolean
  onToggleFavorite: () => void
  onSelect: (id: string) => void
  onClose: () => void
}) {
  if (!p) return null
  const match = weightedMatch(p, weights)
  const comp = p.score_breakdown?.components
  const detail = p.transit_detail || {}
  const tos = tradeoffs(p, pool, weights)
  const totalW = (weights.commute + weights.rent + weights.safety + weights.pest + weights.rating) || 1
  const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${p.address}, ${p.city}, ${p.state} ${p.zip_code}`,
  )}`

  return (
    <>
      <div className="fixed inset-0 z-[1200]" style={{ background: 'rgba(8,8,14,0.55)', backdropFilter: 'blur(2px)' }} onClick={onClose} />
      <aside
        className="fixed top-0 right-0 z-[1300] h-full w-full sm:w-[460px] overflow-y-auto exp-rise"
        style={{ background: 'var(--surface)', borderLeft: '1px solid var(--border)', boxShadow: 'var(--shadow-lg)' }}
      >
        {/* Hero */}
        <div className="p-5" style={{ background: 'linear-gradient(160deg, var(--surface-2), var(--surface))' }}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="exp-kicker mb-1">The full spread</div>
              <h2 className="exp-display" style={{ fontSize: 24, color: 'var(--text)' }}>
                {p.name}
              </h2>
              <div className="flex items-center gap-1 text-[13px] mt-1.5" style={{ color: 'var(--muted)' }}>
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
              <div className="font-extrabold" style={{ fontSize: 22, color: 'var(--text)' }}>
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
              style={favorite ? { borderColor: 'color-mix(in srgb, var(--accent) 55%, transparent)', color: 'var(--accent)' } : undefined}
            >
              <Star size={16} fill={favorite ? 'var(--accent)' : 'none'} color={favorite ? 'var(--accent)' : 'currentColor'} />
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

        {/* Trade-off explorer */}
        {tos.length > 0 && (
          <div className="p-5" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="flex items-center gap-2 mb-1">
              <ArrowLeftRight size={15} style={{ color: 'var(--accent)' }} />
              <h3 className="panel-title">What you give up</h3>
            </div>
            <p className="text-[12px] mb-3" style={{ color: 'var(--muted)' }}>
              Honest deltas vs. your closest alternatives — tap to compare.
            </p>
            <div className="flex flex-col gap-2">
              {tos.map((t) => (
                <button
                  key={t.other.id}
                  onClick={() => onSelect(t.other.id)}
                  className="card text-left"
                  style={{ borderRadius: 12, padding: '10px 12px' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold truncate" style={{ color: 'var(--text)' }}>
                      {t.other.name}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--muted)' }}>
                      {Math.round(weightedMatch(t.other, weights))} match
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {t.deltas.map((d, i) => (
                      <span
                        key={i}
                        className="chip"
                        style={{
                          fontSize: 11,
                          padding: '2px 8px',
                          color: d.good ? '#15803d' : '#b45309',
                          borderColor: d.good ? '#15803d44' : '#b4530944',
                          background: 'transparent',
                        }}
                      >
                        {d.label}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Transparency: how the commute was computed */}
        <div className="p-5" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="flex items-center gap-2 mb-3">
            <Sparkles size={15} style={{ color: 'var(--accent)' }} />
            <h3 className="panel-title">How we got the commute to {meta?.office.label ?? 'the office'}</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Stat icon={<TrainFront size={17} />} label="Transit" value={formatCommute(p.commute_transit_min)} accent={scoreColor(comp?.commute ?? null)} />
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
                <ScoreBar key={c.key} label={`${c.label} · ${Math.round((weights[c.key] / totalW) * 100)}% weight`} value={comp[c.key]} />
              ))}
          </div>
        </div>

        {/* Safety + pest reasons (transparency) */}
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
              {!p.score_breakdown?.pest_reasons?.length && (
                <span className="text-[12px]" style={{ color: 'var(--muted)' }}>Curated prior; refined on refresh.</span>
              )}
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
