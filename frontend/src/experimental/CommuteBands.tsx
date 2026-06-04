import { TrainFront } from 'lucide-react'
import type { Property, Weights } from '../lib/types'
import { groupByBand } from './narrative'
import { ProspectCard } from './ProspectCard'

/**
 * The commute-first feed: homes grouped into time bands so the metric you live
 * with every day — not price — drives how you scan the list.
 */
export function CommuteBands({
  items,
  weights,
  activeId,
  favorites,
  fontsReady,
  onSelect,
  onHover,
  onToggleFavorite,
}: {
  items: Property[]
  weights: Weights
  activeId: string | null
  favorites: Set<string>
  fontsReady: boolean
  onSelect: (id: string) => void
  onHover: (id: string | null) => void
  onToggleFavorite: (id: string) => void
}) {
  const groups = groupByBand(items)

  if (groups.length === 0) {
    return (
      <div className="card p-8 text-center" style={{ borderRadius: 18, color: 'var(--muted)', fontSize: 13 }}>
        No homes match these filters. Try raising max rent or commute.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-7">
      {groups.map(({ band, items: bandItems }) => (
        <section key={band.key}>
          <div className="flex items-baseline gap-3 mb-3">
            <div className="flex items-center gap-2">
              <span
                className="grid place-items-center rounded-lg"
                style={{ width: 26, height: 26, background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <TrainFront size={14} />
              </span>
              <span className="exp-band-label">{band.label}</span>
            </div>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
              {bandItems.length} {bandItems.length === 1 ? 'home' : 'homes'} · {band.blurb}
            </span>
            <span className="exp-rule flex-1 self-center" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
            {bandItems.map((p, i) => (
              <ProspectCard
                key={p.id}
                p={p}
                weights={weights}
                active={p.id === activeId}
                favorite={favorites.has(p.id)}
                fontsReady={fontsReady}
                index={i}
                onSelect={() => onSelect(p.id)}
                onHover={onHover}
                onToggleFavorite={() => onToggleFavorite(p.id)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
