import { scoreColor } from '../lib/format'

export function ScoreDonut({ value, size = 56, label }: { value: number; size?: number; label?: string }) {
  const stroke = 6
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(100, value)) / 100
  const color = scoreColor(value)
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          style={{ transition: 'stroke-dashoffset 0.5s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-extrabold leading-none" style={{ fontSize: size * 0.28, color: 'var(--text)' }}>
          {Math.round(value)}
        </span>
        {label && <span style={{ fontSize: 8, color: 'var(--muted)' }}>{label}</span>}
      </div>
    </div>
  )
}

export function ScoreBar({ label, value, hint }: { label: string; value: number | null; hint?: string }) {
  const v = value ?? 0
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[12px] font-semibold" style={{ color: 'var(--text-soft)' }}>
          {label}
        </span>
        <span className="text-[12px] font-bold" style={{ color: value == null ? 'var(--muted)' : scoreColor(v) }}>
          {value == null ? 'n/a' : Math.round(v)}
        </span>
      </div>
      <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--surface-3)' }}>
        <div
          className="h-full rounded-full"
          style={{ width: `${v}%`, background: scoreColor(v), transition: 'width 0.5s ease' }}
        />
      </div>
      {hint && (
        <div className="text-[11px] mt-1" style={{ color: 'var(--muted)' }}>
          {hint}
        </div>
      )}
    </div>
  )
}

export function Stat({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode
  label: string
  value: React.ReactNode
  accent?: string
}) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="grid place-items-center rounded-xl shrink-0"
        style={{ width: 34, height: 34, background: 'var(--surface-2)', color: accent ?? 'var(--accent)' }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className="label" style={{ fontSize: 10 }}>
          {label}
        </div>
        <div className="text-[13px] font-bold truncate" style={{ color: 'var(--text)' }}>
          {value}
        </div>
      </div>
    </div>
  )
}
