import { SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSidebar } from '../components/FilterSidebar'
import { Insights } from '../components/Insights'
import { MapView } from '../components/MapView'
import { useListings, useMeta, useRefresh } from '../hooks/useData'
import { sortProperties } from '../lib/score'
import type { Filters, SortKey, Weights } from '../lib/types'
import { CommuteBands } from './CommuteBands'
import { ExpHeader, type ExpView } from './ExpHeader'
import { FeaturedSpread } from './FeaturedSpread'
import { ProspectDetail } from './ProspectDetail'
import { useFontsReady } from './pretext'
import type { UiMode } from './UiModeToggle'

const DEFAULT_FILTERS: Filters = {
  search: '',
  minRent: 0,
  maxRent: 1600,
  beds: [],
  neighborhoods: [],
  sources: [],
  amenities: [],
  maxCommute: 60,
  minSafety: 0,
  minPest: 0,
  qualifyingOnly: true,
  shortlistedOnly: false,
}

const DEFAULT_WEIGHTS: Weights = { commute: 40, rent: 25, safety: 15, pest: 10, rating: 10 }

type Toast = { id: number; kind: 'ok' | 'err' | 'info'; text: string }

/**
 * The experimental "Prospect" surface. Self-contained, but reuses the exact same
 * data hooks, scoring, filtering and components as the classic UI — so rankings
 * and behavior stay identical. Only the presentation differs.
 */
export function ExperimentalApp({
  dark,
  onToggleDark,
  onMode,
}: {
  dark: boolean
  onToggleDark: () => void
  onMode: (m: UiMode) => void
}) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS)
  const [sort, setSort] = useState<SortKey>('match')
  const [view, setView] = useState<ExpView>('feed')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('hh:favorites') ?? '[]'))
    } catch {
      return new Set()
    }
  })
  const [toasts, setToasts] = useState<Toast[]>([])

  const metaQ = useMeta()
  const listingsQ = useListings(filters)
  const refresh = useRefresh()
  const fontsReady = useFontsReady()

  const patchFilters = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }))
  const setSearch = (search: string) => patchFilters({ search })

  const toggleFavorite = (id: string) =>
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      localStorage.setItem('hh:favorites', JSON.stringify([...next]))
      return next
    })

  const notify = (kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, kind, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000)
  }

  const onRefresh = () => {
    notify('info', 'Refreshing listings…')
    refresh.mutate(
      { live: true, scrape: false },
      {
        onSuccess: (r) => {
          const added = r.added ? `, +${r.added} new` : ''
          notify('ok', `Updated ${r.total_properties} listings in ${r.duration_seconds.toFixed(1)}s${added}.`)
        },
        onError: (e) => notify('err', `Refresh failed: ${(e as Error).message}`),
      },
    )
  }

  const items = listingsQ.data?.items ?? []

  const visible = useMemo(() => {
    let list = items
    if (filters.shortlistedOnly) list = list.filter((p) => favorites.has(p.id) || p.is_shortlisted)
    return sortProperties(list, sort, weights)
  }, [items, filters.shortlistedOnly, favorites, sort, weights])

  const active = useMemo(() => items.find((p) => p.id === activeId) ?? null, [items, activeId])
  const totalCount = metaQ.data?.total_properties ?? items.length
  const featured = visible[0] ?? null
  const restItems = useMemo(() => visible.slice(1), [visible])

  return (
    <div className="exp h-dvh flex flex-col">
      <ExpHeader
        meta={metaQ.data}
        search={filters.search}
        onSearch={setSearch}
        view={view}
        onView={setView}
        dark={dark}
        onToggleDark={onToggleDark}
        onRefresh={onRefresh}
        refreshing={refresh.isPending}
        shown={visible.length}
        total={totalCount}
        mode="experimental"
        onMode={onMode}
      />

      <div className="flex-1 min-h-0 flex gap-4 p-4 lg:p-5">
        {/* Sidebar (desktop) */}
        <div className="hidden lg:block w-[312px] shrink-0 min-h-0">
          <FilterSidebar
            meta={metaQ.data}
            filters={filters}
            onFilters={patchFilters}
            weights={weights}
            onWeights={setWeights}
            sort={sort}
            onSort={setSort}
          />
        </div>

        {/* Sidebar (mobile overlay) */}
        {filtersOpen && (
          <div className="lg:hidden fixed inset-0 z-[1400]">
            <div className="absolute inset-0" style={{ background: 'rgba(8,8,14,0.55)', backdropFilter: 'blur(2px)' }} onClick={() => setFiltersOpen(false)} />
            <div className="absolute top-0 left-0 h-full w-[320px] max-w-[88vw] p-3">
              <FilterSidebar
                meta={metaQ.data}
                filters={filters}
                onFilters={patchFilters}
                weights={weights}
                onWeights={setWeights}
                sort={sort}
                onSort={setSort}
              />
            </div>
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto pr-1">
          {listingsQ.isError ? (
            <div className="card h-full grid place-items-center text-center p-6" style={{ borderRadius: 18 }}>
              <div>
                <div className="text-[15px] font-bold mb-1" style={{ color: 'var(--text)' }}>
                  Couldn't reach the API
                </div>
                <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
                  {(listingsQ.error as Error)?.message}. Make sure the backend is running on port 8000.
                </p>
              </div>
            </div>
          ) : view === 'insights' ? (
            <Insights properties={visible} weights={weights} onSelect={setActiveId} />
          ) : view === 'map' ? (
            <div className="h-full min-h-[60vh]">
              <MapView
                properties={visible}
                meta={metaQ.data}
                weights={weights}
                activeId={activeId}
                hoveredId={hoveredId}
                onSelect={setActiveId}
                onHover={setHoveredId}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {listingsQ.isLoading && (
                <div className="text-[13px] p-4" style={{ color: 'var(--muted)' }}>Laying out listings…</div>
              )}
              {featured && (
                <FeaturedSpread property={featured} weights={weights} dark={dark} onOpen={() => setActiveId(featured.id)} />
              )}
              <CommuteBands
                items={restItems}
                weights={weights}
                activeId={activeId}
                favorites={favorites}
                fontsReady={fontsReady}
                onSelect={setActiveId}
                onHover={setHoveredId}
                onToggleFavorite={toggleFavorite}
              />
            </div>
          )}
        </main>
      </div>

      {/* Mobile filters FAB */}
      <button
        className="btn btn-primary lg:hidden fixed right-4 z-[900]"
        style={{
          borderRadius: 999,
          padding: '12px 16px',
          boxShadow: 'var(--shadow-lg)',
          bottom: 'calc(1rem + env(safe-area-inset-bottom))',
        }}
        onClick={() => setFiltersOpen(true)}
      >
        <SlidersHorizontal size={16} /> Filters
      </button>

      <ProspectDetail
        p={active}
        pool={visible}
        meta={metaQ.data}
        weights={weights}
        favorite={active ? favorites.has(active.id) : false}
        onToggleFavorite={() => active && toggleFavorite(active.id)}
        onSelect={setActiveId}
        onClose={() => setActiveId(null)}
      />

      {/* Toasts */}
      <div
        className="fixed left-1/2 -translate-x-1/2 z-[1500] flex flex-col gap-2 items-center px-3 w-full max-w-[92vw] sm:w-auto"
        style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="card px-4 py-2.5 text-[13px] font-medium exp-rise flex items-center gap-2"
            style={{
              boxShadow: 'var(--shadow-lg)',
              borderColor: t.kind === 'ok' ? '#15803d55' : t.kind === 'err' ? '#dc262655' : 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 99,
                background: t.kind === 'ok' ? '#15803d' : t.kind === 'err' ? '#dc2626' : 'var(--accent)',
              }}
            />
            {t.text}
            <button className="btn btn-ghost" style={{ padding: 2 }} onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
