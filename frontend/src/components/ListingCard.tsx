import { Bug, Clock, MapPin, ShieldCheck, Star, TrainFront } from 'lucide-react'
import { commuteGoodness, formatBeds, formatCommute, formatRent, initials, scoreColor } from '../lib/format'
import { weightedMatch } from '../lib/score'
import type { Property, Weights } from '../lib/types'
import { ScoreDonut } from './primitives'

export function ListingCard({
  p,
  weights,
  active,
  favorite,
  onSelect,
  onHover,
  onToggleFavorite,
}: {
  p: Property
  weights: Weights
  active: boolean
  favorite: boolean
  onSelect: () => void
  onHover: (id: string | null) => void
  onToggleFavorite: () => void
}) {
  const match = weightedMatch(p, weights)
  return (
    <div
      className="card p-3.5 cursor-pointer transition-all fade-up"
      onClick={onSelect}
      onMouseEnter={() => onHover(p.id)}
      onMouseLeave={() => onHover(null)}
      style={{
        borderColor: active ? 'var(--accent)' : 'var(--border)',
        boxShadow: active ? '0 0 0 2px color-mix(in srgb, var(--accent) 45%, transparent)' : 'var(--shadow)',
      }}
    >
      <div className="flex gap-3">
        {/* Avatar / match */}
        <div className="shrink-0 flex flex-col items-center gap-2">
          <div
            className="grid place-items-center rounded-2xl text-[15px] font-extrabold"
            style={{ width: 52, height: 52, background: 'var(--surface-2)', color: 'var(--accent)' }}
          >
            {initials(p.name)}
          </div>
          <ScoreDonut value={match} size={44} label="match" />
        </div>

        {/* Body */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[14px] font-bold truncate" style={{ color: 'var(--text)' }}>
                  {p.name}
                </h3>
                {p.is_shortlisted && (
                  <span className="chip chip-active" style={{ padding: '1px 7px', fontSize: 10 }}>
                    Shortlisted
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 text-[12px] truncate" style={{ color: 'var(--muted)' }}>
                <MapPin size={12} /> {p.neighborhood} · {p.address}
              </div>
            </div>
            <button
              className="btn btn-ghost shrink-0"
              style={{ padding: 6 }}
              onClick={(e) => {
                e.stopPropagation()
                onToggleFavorite()
              }}
              title={favorite ? 'Remove from shortlist' : 'Add to shortlist'}
            >
              <Star size={17} fill={favorite ? '#f5b301' : 'none'} color={favorite ? '#f5b301' : 'var(--muted)'} />
            </button>
          </div>

          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-[16px] font-extrabold" style={{ color: 'var(--text)' }}>
              {formatRent(p.rent_min, p.rent_max)}
            </span>
            <span className="text-[12px]" style={{ color: 'var(--muted)' }}>
              {formatBeds(p.beds_min, p.beds_max)}
            </span>
            {!p.qualifies && (
              <span className="chip" style={{ padding: '1px 7px', fontSize: 10, color: '#c2410c', borderColor: '#c2410c55' }}>
                over filters
              </span>
            )}
          </div>

          {/* Mini metrics */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[12px]">
            <span className="flex items-center gap-1" style={{ color: scoreColor(commuteGoodness(p.commute_transit_min)) }} title="Transit commute to office">
              <TrainFront size={13} /> {formatCommute(p.commute_transit_min)}
            </span>
            <span className="flex items-center gap-1" style={{ color: 'var(--muted)' }} title="Drive time">
              <Clock size={13} /> {formatCommute(p.commute_drive_min)} drive
            </span>
            <span className="flex items-center gap-1" style={{ color: scoreColor(p.safety_score) }} title="Safety score">
              <ShieldCheck size={13} /> {p.safety_score == null ? '—' : Math.round(p.safety_score)}
            </span>
            <span className="flex items-center gap-1" style={{ color: scoreColor(p.pest_score) }} title="Pest-free score">
              <Bug size={13} /> {p.pest_score == null ? '—' : Math.round(p.pest_score)}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
