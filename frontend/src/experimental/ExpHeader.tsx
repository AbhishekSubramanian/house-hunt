import { Download, LayoutList, Map as MapIcon, Moon, RefreshCw, Search, Sparkles, Sun, TrendingUp } from 'lucide-react'
import { exportCsvUrl } from '../lib/api'
import { relativeTime } from '../lib/format'
import type { Meta } from '../lib/types'
import { UiModeToggle, type UiMode } from './UiModeToggle'

export type ExpView = 'feed' | 'map' | 'insights'

const VIEWS: { id: ExpView; label: string; icon: React.ReactNode }[] = [
  { id: 'feed', label: 'Feed', icon: <LayoutList size={15} /> },
  { id: 'map', label: 'Map', icon: <MapIcon size={15} /> },
  { id: 'insights', label: 'Insights', icon: <TrendingUp size={15} /> },
]

export function ExpHeader({
  meta,
  search,
  onSearch,
  view,
  onView,
  dark,
  onToggleDark,
  onRefresh,
  refreshing,
  shown,
  total,
  mode,
  onMode,
}: {
  meta?: Meta
  search: string
  onSearch: (v: string) => void
  view: ExpView
  onView: (v: ExpView) => void
  dark: boolean
  onToggleDark: () => void
  onRefresh: () => void
  refreshing: boolean
  shown: number
  total: number
  mode: UiMode
  onMode: (m: UiMode) => void
}) {
  return (
    <header
      className="sticky top-0 z-[1100] px-4 lg:px-6 py-3 flex items-center gap-3 flex-wrap"
      style={{
        background: 'color-mix(in srgb, var(--surface) 86%, transparent)',
        backdropFilter: 'blur(14px)',
        borderBottom: '1px solid var(--border)',
      }}
    >
      <div className="flex items-center gap-3 mr-1">
        <div
          className="grid place-items-center rounded-2xl shrink-0"
          style={{
            width: 42,
            height: 42,
            background: 'linear-gradient(145deg, var(--accent-2), var(--accent))',
            color: 'var(--accent-ink)',
            boxShadow: 'var(--glow)',
          }}
        >
          <Sparkles size={20} />
        </div>
        <div className="leading-tight">
          <h1 className="exp-display" style={{ fontSize: 16, color: 'var(--text)' }}>
            House Hunt
          </h1>
          <p className="text-[11px] font-bold hidden sm:block" style={{ color: 'var(--accent)', letterSpacing: '0.08em' }}>
            PROSPECT · EXPERIMENTAL
          </p>
        </div>
      </div>

      <div className="relative order-last w-full sm:order-none sm:flex-1 sm:w-auto sm:min-w-[180px] sm:max-w-[420px]">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
        <input
          className="input pl-9"
          placeholder="Search name, address, neighborhood…"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
        {VIEWS.map((v) => (
          <button
            key={v.id}
            className="btn btn-ghost"
            onClick={() => onView(v.id)}
            style={view === v.id ? { background: 'var(--surface)', boxShadow: 'var(--shadow)', color: 'var(--accent)' } : { color: 'var(--muted)' }}
            title={v.label}
          >
            {v.icon}
            <span className="hidden md:inline">{v.label}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 ml-auto">
        <div className="hidden lg:block text-right mr-1">
          <div className="text-[12px] font-bold" style={{ color: 'var(--text)' }}>
            {shown} / {total} shown
          </div>
          <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
            Updated {relativeTime(meta?.last_updated ?? null)}
          </div>
        </div>

        <a className="btn btn-ghost" href={exportCsvUrl} title="Export CSV">
          <Download size={15} />
        </a>
        <button className="btn btn-ghost" onClick={onToggleDark} title="Toggle theme">
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <button className="btn btn-primary" onClick={onRefresh} disabled={refreshing} title="Refresh live listings">
          <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
          <span className="hidden sm:inline">{refreshing ? 'Refreshing…' : 'Refresh'}</span>
        </button>
        <UiModeToggle mode={mode} onChange={onMode} />
      </div>
    </header>
  )
}
