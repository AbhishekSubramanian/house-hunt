import { Bug, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles, Star } from 'lucide-react'
import { normalizeWeights } from '../lib/score'
import type { Filters, Meta, SortKey, Weights } from '../lib/types'

const BEDS = [
  { v: 0, label: 'Studio' },
  { v: 1, label: '1 bd' },
  { v: 2, label: '2 bd' },
  { v: 3, label: '3+ bd' },
]

const SORTS: { v: SortKey; label: string }[] = [
  { v: 'match', label: 'Best match' },
  { v: 'commute', label: 'Commute' },
  { v: 'rent', label: 'Rent' },
  { v: 'safety', label: 'Safety' },
  { v: 'pest', label: 'Pest-free' },
  { v: 'name', label: 'Name' },
]

const WEIGHT_META: { key: keyof Weights; label: string; icon: React.ReactNode }[] = [
  { key: 'commute', label: 'Commute', icon: <Sparkles size={13} /> },
  { key: 'rent', label: 'Affordability', icon: <Sparkles size={13} /> },
  { key: 'safety', label: 'Safety', icon: <ShieldCheck size={13} /> },
  { key: 'pest', label: 'Pest-free', icon: <Bug size={13} /> },
  { key: 'rating', label: 'Ratings', icon: <Star size={13} /> },
]

function Section({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="px-4 py-4" style={{ borderTop: '1px solid var(--border)' }}>
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="panel-title">{title}</h3>
        {hint && <span className="text-[11px]" style={{ color: 'var(--muted)' }}>{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button className="flex items-center gap-2.5 w-full" onClick={() => onChange(!checked)}>
      <span
        className="relative rounded-full shrink-0 transition-colors"
        style={{ width: 36, height: 20, background: checked ? 'var(--accent)' : 'var(--surface-3)' }}
      >
        <span
          className="absolute top-0.5 rounded-full bg-white transition-all"
          style={{ width: 16, height: 16, left: checked ? 18 : 2 }}
        />
      </span>
      <span className="text-[13px] font-medium" style={{ color: 'var(--text-soft)' }}>
        {label}
      </span>
    </button>
  )
}

export function FilterSidebar({
  meta,
  filters,
  onFilters,
  weights,
  onWeights,
  sort,
  onSort,
}: {
  meta?: Meta
  filters: Filters
  onFilters: (patch: Partial<Filters>) => void
  weights: Weights
  onWeights: (w: Weights) => void
  sort: SortKey
  onSort: (s: SortKey) => void
}) {
  const cap = meta?.price_cap ?? 1600
  const norm = normalizeWeights(weights)

  const toggleIn = (key: 'beds' | 'neighborhoods' | 'amenities', value: never) => {
    const arr = filters[key] as unknown[]
    const next = arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value]
    onFilters({ [key]: next } as unknown as Partial<Filters>)
  }

  const reset = () =>
    onFilters({
      search: '',
      minRent: 0,
      maxRent: cap,
      beds: [],
      neighborhoods: [],
      sources: [],
      amenities: [],
      maxCommute: 60,
      minSafety: 0,
      minPest: 0,
      qualifyingOnly: true,
      shortlistedOnly: false,
    })

  return (
    <aside
      className="card overflow-y-auto h-full"
      style={{ borderRadius: 18 }}
    >
      <div className="px-4 pt-4 pb-1 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SlidersHorizontal size={16} style={{ color: 'var(--accent)' }} />
          <h2 className="text-[14px] font-extrabold" style={{ color: 'var(--text)' }}>
            Filters
          </h2>
        </div>
        <button className="btn btn-ghost text-[12px]" onClick={reset}>
          <RotateCcw size={13} /> Reset
        </button>
      </div>

      {/* Sort + weight tuner */}
      <Section title="Sort by">
        <div className="grid grid-cols-3 gap-1.5">
          {SORTS.map((s) => (
            <button
              key={s.v}
              className="chip justify-center"
              onClick={() => onSort(s.v)}
              style={sort === s.v ? activeChip : undefined}
            >
              {s.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="What matters to you" hint="tune the match score">
        <div className="space-y-3">
          {WEIGHT_META.map((w) => (
            <div key={w.key}>
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-soft)' }}>
                  {w.icon}
                  {w.label}
                </span>
                <span className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                  {Math.round(norm[w.key] * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={weights[w.key]}
                onChange={(e) => onWeights({ ...weights, [w.key]: Number(e.target.value) })}
              />
            </div>
          ))}
        </div>
      </Section>

      {/* Rent */}
      <Section title="Max rent" hint={`$${filters.maxRent.toLocaleString()}`}>
        <input
          type="range"
          min={600}
          max={cap}
          step={25}
          value={filters.maxRent}
          onChange={(e) => onFilters({ maxRent: Number(e.target.value) })}
        />
        <div className="flex justify-between text-[11px] mt-1" style={{ color: 'var(--muted)' }}>
          <span>$600</span>
          <span>${cap.toLocaleString()} cap</span>
        </div>
        <p className="text-[11px] mt-2" style={{ color: 'var(--muted)' }}>
          Filters by a community's lowest available rent.
        </p>
      </Section>

      {/* Beds */}
      <Section title="Bedrooms">
        <div className="flex gap-1.5">
          {BEDS.map((b) => (
            <button
              key={b.v}
              className="chip justify-center flex-1"
              onClick={() => toggleIn('beds', b.v as never)}
              style={filters.beds.includes(b.v) ? activeChip : undefined}
            >
              {b.label}
            </button>
          ))}
        </div>
      </Section>

      {/* Commute */}
      <Section title="Max commute" hint={`${filters.maxCommute} min`}>
        <input
          type="range"
          min={15}
          max={90}
          step={5}
          value={filters.maxCommute}
          onChange={(e) => onFilters({ maxCommute: Number(e.target.value) })}
        />
        <div className="flex justify-between text-[11px] mt-1" style={{ color: 'var(--muted)' }}>
          <span>15 min</span>
          <span>90 min</span>
        </div>
      </Section>

      {/* Neighborhoods */}
      {meta && meta.neighborhoods.length > 0 && (
        <Section title="Neighborhood">
          <div className="flex flex-wrap gap-1.5">
            {meta.neighborhoods.map((n) => (
              <button
                key={n}
                className="chip"
                onClick={() => toggleIn('neighborhoods', n as never)}
                style={filters.neighborhoods.includes(n) ? activeChip : undefined}
              >
                {n}
              </button>
            ))}
          </div>
        </Section>
      )}

      {/* Safety + pest */}
      <Section title="Quality floors">
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-soft)' }}>
                <ShieldCheck size={13} /> Min safety
              </span>
              <span className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                {filters.minSafety}
              </span>
            </div>
            <input type="range" min={0} max={95} step={5} value={filters.minSafety} onChange={(e) => onFilters({ minSafety: Number(e.target.value) })} />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-soft)' }}>
                <Bug size={13} /> Min pest-free
              </span>
              <span className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                {filters.minPest}
              </span>
            </div>
            <input type="range" min={0} max={95} step={5} value={filters.minPest} onChange={(e) => onFilters({ minPest: Number(e.target.value) })} />
          </div>
        </div>
      </Section>

      {/* Amenities */}
      {meta && meta.amenities.length > 0 && (
        <Section title="Must-have amenities" hint="all selected">
          <div className="flex flex-wrap gap-1.5">
            {meta.amenities.map((a) => (
              <button
                key={a}
                className="chip"
                onClick={() => toggleIn('amenities', a as never)}
                style={filters.amenities.includes(a) ? activeChip : undefined}
              >
                {a}
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Show">
        <div className="space-y-3">
          <Toggle checked={filters.qualifyingOnly} onChange={(v) => onFilters({ qualifyingOnly: v })} label="Only commute + budget matches" />
          <Toggle checked={filters.shortlistedOnly} onChange={(v) => onFilters({ shortlistedOnly: v })} label="Only my shortlist" />
        </div>
      </Section>
    </aside>
  )
}

const activeChip: React.CSSProperties = {
  background: 'var(--accent-soft)',
  color: 'var(--accent)',
  borderColor: 'color-mix(in srgb, var(--accent) 45%, transparent)',
}
