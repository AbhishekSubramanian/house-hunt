import { Bug, ShieldCheck, Star, TrainFront } from 'lucide-react'
import { useRef } from 'react'
import { commuteGoodness, formatBeds, formatCommute, formatRent, scoreColor } from '../lib/format'
import { weightedMatch } from '../lib/score'
import type { Property, Weights } from '../lib/types'
import { narrative } from './narrative'
import { fontString, useElementWidth, useMeasuredText } from './pretext'

const BODY_SIZE = 13
const BODY_LH = 20
const MAX_LINES = 3
const BODY_FONT = fontString(400, BODY_SIZE)

/**
 * A feed card whose blurb is PRE-MEASURED by pretext: we know the exact line
 * count/height before paint, so the text block reserves precise space (no layout
 * shift) and truncates on a real line boundary instead of a guessed CSS clamp.
 */
export function ProspectCard({
  p,
  weights,
  active,
  favorite,
  fontsReady,
  index = 0,
  onSelect,
  onHover,
  onToggleFavorite,
}: {
  p: Property
  weights: Weights
  active: boolean
  favorite: boolean
  fontsReady: boolean
  index?: number
  onSelect: () => void
  onHover: (id: string | null) => void
  onToggleFavorite: () => void
}) {
  const textRef = useRef<HTMLParagraphElement>(null)
  const textWidth = useElementWidth(textRef)
  const blurb = useMeasuredText(narrative(p), BODY_FONT, textWidth, BODY_LH, MAX_LINES, fontsReady)
  const match = Math.round(weightedMatch(p, weights))
  const reserved = blurb.height || MAX_LINES * BODY_LH

  return (
    <div
      className="card exp-card exp-rise cursor-pointer"
      data-active={active}
      onClick={onSelect}
      onMouseEnter={() => onHover(p.id)}
      onMouseLeave={() => onHover(null)}
      style={{
        borderRadius: 16,
        padding: 16,
        // Staggered reveal — `backwards` fill holds each card hidden until its turn.
        animationDelay: `${Math.min(index * 45, 360)}ms`,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="exp-display truncate" style={{ fontSize: 17, color: 'var(--text)' }}>
            {p.name}
          </h3>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-extrabold" style={{ fontSize: 15, color: 'var(--text)' }}>
              {formatRent(p.rent_min, p.rent_max)}
            </span>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>{formatBeds(p.beds_min, p.beds_max)}</span>
            {p.is_shortlisted && (
              <span className="chip chip-active" style={{ padding: '1px 7px', fontSize: 10 }}>
                Shortlisted
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="text-right">
            <div className="font-extrabold leading-none" style={{ fontSize: 20, color: 'var(--accent)' }}>
              {match}
            </div>
            <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--muted)' }}>MATCH</div>
          </div>
          <button
            className="btn btn-ghost"
            style={{ padding: 6 }}
            onClick={(e) => {
              e.stopPropagation()
              onToggleFavorite()
            }}
            title={favorite ? 'Remove from shortlist' : 'Add to shortlist'}
          >
            <Star size={16} fill={favorite ? 'var(--accent)' : 'none'} color={favorite ? 'var(--accent)' : 'var(--muted)'} />
          </button>
        </div>
      </div>

      {/* pretext-measured blurb: height reserved exactly, truncated on a real line */}
      <p
        ref={textRef}
        style={{
          marginTop: 10,
          fontSize: BODY_SIZE,
          lineHeight: `${BODY_LH}px`,
          color: 'var(--text-soft)',
          height: reserved,
          overflow: 'hidden',
        }}
      >
        {blurb.text}
      </p>

      <div className="exp-rule mt-3" />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3" style={{ fontSize: 12 }}>
        <span className="flex items-center gap-1" style={{ color: scoreColor(commuteGoodness(p.commute_transit_min)) }} title="Transit commute">
          <TrainFront size={13} /> {formatCommute(p.commute_transit_min)}
        </span>
        <span className="flex items-center gap-1" style={{ color: 'var(--muted)' }} title="Drive time">
          {formatCommute(p.commute_drive_min)} drive
        </span>
        <span className="flex items-center gap-1" style={{ color: scoreColor(p.safety_score) }} title="Safety score">
          <ShieldCheck size={13} /> {p.safety_score == null ? '—' : Math.round(p.safety_score)}
        </span>
        <span className="flex items-center gap-1" style={{ color: scoreColor(p.pest_score) }} title="Pest-free score">
          <Bug size={13} /> {p.pest_score == null ? '—' : Math.round(p.pest_score)}
        </span>
        <span
          className="ml-auto inline-flex items-center gap-1.5"
          style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)' }}
          title="This blurb was pre-measured by pretext: the exact line count and height are known before paint, so the card reserves precise space (no layout shift) and truncates on a real line boundary."
        >
          <span style={{ width: 5, height: 5, borderRadius: 999, background: 'var(--highlight)' }} aria-hidden />
          pretext · {blurb.lines.length || MAX_LINES} ln{blurb.clipped ? ' · clipped' : ''}
        </span>
      </div>
    </div>
  )
}
