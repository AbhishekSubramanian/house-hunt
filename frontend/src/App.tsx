import { SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { FilterSidebar } from './components/FilterSidebar'
import { Header, type ViewMode } from './components/Header'
import { Insights } from './components/Insights'
import { ListingCard } from './components/ListingCard'
import { ListingDetail } from './components/ListingDetail'
import { MapView } from './components/MapView'
import { ExperimentalApp } from './experimental/ExperimentalApp'
import type { UiMode } from './experimental/UiModeToggle'
import { useListings, useMeta, useRefresh } from './hooks/useData'
import { useMediaQuery } from './hooks/useMediaQuery'
import { sortProperties } from './lib/score'
import type { Filters, SortKey, Weights } from './lib/types'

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

export default function App() {
  const [dark, setDark] = useState(() => localStorage.getItem('hh:dark') !== 'false')
  const [uiMode, setUiMode] = useState<UiMode>(() => (localStorage.getItem('hh:ui') === 'experimental' ? 'experimental' : 'classic'))
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS)
  const [sort, setSort] = useState<SortKey>('match')
  const [view, setView] = useState<ViewMode>('split')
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
  const isDesktop = useMediaQuery('(min-width: 768px)')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('hh:dark', String(dark))
  }, [dark])

  const changeUiMode = (m: UiMode) => {
    setUiMode(m)
    localStorage.setItem('hh:ui', m)
  }

  const patchFilters = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }))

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

  // Search is part of the server query; mirror it into filters.
  const setSearch = (search: string) => patchFilters({ search })

  // Opt-in experimental "Prospect" surface — additive, reuses the same data/logic.
  if (uiMode === 'experimental') {
    return <ExperimentalApp dark={dark} onToggleDark={() => setDark((d) => !d)} onMode={changeUiMode} />
  }

  return (
    <div className="h-dvh flex flex-col">
      <Header
        meta={metaQ.data}
        search={filters.search}
        onSearch={setSearch}
        view={view}
        onView={setView}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        onRefresh={onRefresh}
        refreshing={refresh.isPending}
        shown={visible.length}
        total={totalCount}
        uiMode={uiMode}
        onUiMode={changeUiMode}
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
            <div className="absolute inset-0" style={{ background: 'rgba(2,6,16,0.55)' }} onClick={() => setFiltersOpen(false)} />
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
        <main className="flex-1 min-w-0 min-h-0">
          {listingsQ.isError ? (
            <div className="card h-full grid place-items-center text-center p-6">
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
            <MapView
              properties={visible}
              meta={metaQ.data}
              weights={weights}
              activeId={activeId}
              hoveredId={hoveredId}
              onSelect={setActiveId}
              onHover={setHoveredId}
            />
          ) : (
            <div className={`h-full min-h-0 flex gap-4 ${view === 'split' ? '' : ''}`}>
              <ListPane
                view={view}
                loading={listingsQ.isLoading}
                count={visible.length}
                empty={!listingsQ.isLoading && visible.length === 0}
              >
                {visible.map((p) => (
                  <ListingCard
                    key={p.id}
                    p={p}
                    weights={weights}
                    active={p.id === activeId}
                    favorite={favorites.has(p.id)}
                    onSelect={() => setActiveId(p.id)}
                    onHover={setHoveredId}
                    onToggleFavorite={() => toggleFavorite(p.id)}
                  />
                ))}
              </ListPane>

              {view === 'split' && isDesktop && (
                <div className="flex-1 min-w-0 min-h-0">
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
              )}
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

      <ListingDetail
        p={active}
        meta={metaQ.data}
        weights={weights}
        favorite={active ? favorites.has(active.id) : false}
        onToggleFavorite={() => active && toggleFavorite(active.id)}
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
            className="card px-4 py-2.5 text-[13px] font-medium fade-up flex items-center gap-2"
            style={{
              boxShadow: 'var(--shadow-lg)',
              borderColor:
                t.kind === 'ok' ? '#10b98155' : t.kind === 'err' ? '#ef444455' : 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 99,
                background: t.kind === 'ok' ? '#10b981' : t.kind === 'err' ? '#ef4444' : 'var(--accent)',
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

function ListPane({
  view,
  loading,
  count,
  empty,
  children,
}: {
  view: ViewMode
  loading: boolean
  count: number
  empty: boolean
  children: React.ReactNode
}) {
  const width = view === 'split' ? 'w-full md:w-[420px] md:shrink-0' : 'w-full'
  const grid = view === 'list' ? 'grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-3' : 'flex flex-col gap-3'
  return (
    <div className={`${width} h-full min-h-0 overflow-y-auto pr-1`}>
      {loading && <div className="text-[13px] p-4" style={{ color: 'var(--muted)' }}>Loading listings…</div>}
      {empty && (
        <div className="card p-6 text-center text-[13px]" style={{ color: 'var(--muted)' }}>
          No homes match these filters. Try raising max rent or commute.
        </div>
      )}
      {!loading && count > 0 && <div className={grid}>{children}</div>}
    </div>
  )
}
