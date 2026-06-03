import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { formatRent, scoreColor } from '../lib/format'
import { weightedMatch } from '../lib/score'
import type { Property, Weights } from '../lib/types'

export function Insights({
  properties,
  weights,
  onSelect,
}: {
  properties: Property[]
  weights: Weights
  onSelect: (id: string) => void
}) {
  const scatter = useMemo(
    () =>
      properties
        .filter((p) => p.rent_min != null && p.commute_transit_min != null)
        .map((p) => ({
          id: p.id,
          name: p.name,
          rent: p.rent_min as number,
          commute: p.commute_transit_min as number,
          match: weightedMatch(p, weights),
          shortlisted: p.is_shortlisted,
        })),
    [properties, weights],
  )

  const byNeighborhood = useMemo(() => {
    const m = new Map<string, { sum: number; n: number }>()
    for (const p of properties) {
      if (p.rent_min == null) continue
      const cur = m.get(p.neighborhood) ?? { sum: 0, n: 0 }
      cur.sum += p.rent_min
      cur.n += 1
      m.set(p.neighborhood, cur)
    }
    return [...m.entries()]
      .map(([name, v]) => ({ name, rent: Math.round(v.sum / v.n), n: v.n }))
      .sort((a, b) => a.rent - b.rent)
  }, [properties])

  const stats = useMemo(() => {
    if (properties.length === 0) return null
    const withRent = properties.filter((p) => p.rent_min != null)
    const withCommute = properties.filter((p) => p.commute_transit_min != null)
    const cheapest = withRent.reduce((a, b) => ((a.rent_min as number) < (b.rent_min as number) ? a : b))
    const fastest = withCommute.reduce((a, b) =>
      (a.commute_transit_min as number) < (b.commute_transit_min as number) ? a : b,
    )
    const best = [...properties].sort((a, b) => weightedMatch(b, weights) - weightedMatch(a, weights))[0]
    const avgRent = Math.round(withRent.reduce((s, p) => s + (p.rent_min as number), 0) / (withRent.length || 1))
    return { cheapest, fastest, best, avgRent, count: properties.length }
  }, [properties, weights])

  if (!stats) {
    return (
      <div className="card h-full grid place-items-center" style={{ color: 'var(--muted)' }}>
        No properties match the current filters.
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto space-y-4 pr-1">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Matching homes" value={String(stats.count)} sub="after filters" />
        <StatCard label="Avg. starting rent" value={`$${stats.avgRent.toLocaleString()}`} sub="lowest floorplan" />
        <StatCard
          label="Fastest commute"
          value={`${Math.round(stats.fastest.commute_transit_min as number)} min`}
          sub={stats.fastest.name}
          onClick={() => onSelect(stats.fastest.id)}
        />
        <StatCard
          label="Top match"
          value={`${Math.round(weightedMatch(stats.best, weights))}`}
          sub={stats.best.name}
          onClick={() => onSelect(stats.best.id)}
        />
      </div>

      <div className="card p-4">
        <h3 className="panel-title mb-1">Rent vs. transit commute</h3>
        <p className="text-[12px] mb-3" style={{ color: 'var(--muted)' }}>
          Bottom-left is the sweet spot: cheaper and closer. Point color = match score.
        </p>
        <ResponsiveContainer width="100%" height={300}>
          <ScatterChart margin={{ top: 8, right: 16, bottom: 16, left: 4 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis
              type="number"
              dataKey="rent"
              name="Rent"
              tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              stroke="var(--border-strong)"
              domain={['dataMin - 50', 'dataMax + 50']}
            />
            <YAxis
              type="number"
              dataKey="commute"
              name="Commute"
              unit="m"
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              stroke="var(--border-strong)"
            />
            <ZAxis type="number" dataKey="match" range={[60, 320]} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<ScatterTip />} />
            <Scatter
              data={scatter}
              cursor="pointer"
              onClick={(d: unknown) => {
                const id = (d as { payload?: { id?: string } })?.payload?.id
                if (id) onSelect(id)
              }}
            >
              {scatter.map((d) => (
                <Cell
                  key={d.id}
                  fill={scoreColor(d.match)}
                  stroke={d.shortlisted ? '#f5b301' : 'var(--surface)'}
                  strokeWidth={d.shortlisted ? 2 : 1}
                />
              ))}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <div className="card p-4">
        <h3 className="panel-title mb-3">Average starting rent by neighborhood</h3>
        <ResponsiveContainer width="100%" height={Math.max(160, byNeighborhood.length * 46)}>
          <BarChart data={byNeighborhood} layout="vertical" margin={{ left: 10, right: 24 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`} tick={{ fill: 'var(--muted)', fontSize: 11 }} stroke="var(--border-strong)" />
            <YAxis type="category" dataKey="name" width={140} tick={{ fill: 'var(--text-soft)', fontSize: 11 }} stroke="var(--border-strong)" />
            <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<BarTip />} />
            <Bar dataKey="rent" radius={[0, 6, 6, 0]} barSize={20}>
              {byNeighborhood.map((d) => (
                <Cell key={d.name} fill="var(--accent)" />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function StatCard({ label, value, sub, onClick }: { label: string; value: string; sub?: string; onClick?: () => void }) {
  return (
    <button
      className="card p-3.5 text-left"
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      <div className="label">{label}</div>
      <div className="text-[20px] font-extrabold mt-1" style={{ color: 'var(--text)' }}>{value}</div>
      {sub && <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--muted)' }}>{sub}</div>}
    </button>
  )
}

function ScatterTip({ active, payload }: { active?: boolean; payload?: { payload: { name: string; rent: number; commute: number; match: number } }[] }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="card p-2.5 text-[12px]" style={{ boxShadow: 'var(--shadow-lg)' }}>
      <div className="font-bold" style={{ color: 'var(--text)' }}>{d.name}</div>
      <div style={{ color: 'var(--muted)' }}>{formatRent(d.rent, null)} · {Math.round(d.commute)} min · match {Math.round(d.match)}</div>
    </div>
  )
}

function BarTip({ active, payload }: { active?: boolean; payload?: { payload: { name: string; rent: number; n: number } }[] }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="card p-2.5 text-[12px]" style={{ boxShadow: 'var(--shadow-lg)' }}>
      <div className="font-bold" style={{ color: 'var(--text)' }}>{d.name}</div>
      <div style={{ color: 'var(--muted)' }}>avg ${d.rent.toLocaleString()} · {d.n} {d.n === 1 ? 'home' : 'homes'}</div>
    </div>
  )
}
