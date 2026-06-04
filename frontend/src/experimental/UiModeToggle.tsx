import { Sparkles, SquareStack } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'

export type UiMode = 'classic' | 'experimental'

/**
 * A playful animated pill that flips between the Classic UI and the experimental
 * "Prospect" surface. The iris thumb springs to the active segment.
 */
export function UiModeToggle({ mode, onChange }: { mode: UiMode; onChange: (m: UiMode) => void }) {
  const classicRef = useRef<HTMLButtonElement>(null)
  const expRef = useRef<HTMLButtonElement>(null)
  const [thumb, setThumb] = useState<{ left: number; width: number }>({ left: 4, width: 0 })

  useLayoutEffect(() => {
    const el = mode === 'classic' ? classicRef.current : expRef.current
    if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth })
  }, [mode])

  const segColor = (active: boolean) => (active ? 'var(--accent-ink)' : 'var(--muted)')

  return (
    <div className="ui-toggle" role="tablist" aria-label="Interface style">
      <span className="ui-toggle__thumb" style={{ left: thumb.left, width: thumb.width }} aria-hidden />
      <button
        ref={classicRef}
        role="tab"
        aria-selected={mode === 'classic'}
        className="ui-toggle__seg"
        style={{ color: segColor(mode === 'classic') }}
        onClick={() => onChange('classic')}
      >
        <SquareStack size={13} /> Classic
      </button>
      <button
        ref={expRef}
        role="tab"
        aria-selected={mode === 'experimental'}
        className="ui-toggle__seg"
        style={{ color: segColor(mode === 'experimental') }}
        onClick={() => onChange('experimental')}
      >
        <Sparkles size={13} className="ui-toggle__spark" /> Prospect
      </button>
    </div>
  )
}
