import { ArrowUpRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatRent, initials } from '../lib/format'
import { weightedMatch } from '../lib/score'
import type { Property, Weights } from '../lib/types'
import { narrative } from './narrative'
import { DISPLAY_FAMILY, fontString, flowParagraph, useElementWidth, useFontsReady } from './pretext'

function readVars(el: HTMLElement, names: string[]): Record<string, string> {
  const cs = getComputedStyle(el)
  const out: Record<string, string> = {}
  for (const n of names) out[n] = cs.getPropertyValue(n).trim()
  return out
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/**
 * The editorial hero — a property's story laid out ENTIRELY by pretext on a
 * <canvas>: the narrative wraps around the photo plate (variable-width line
 * ranges), repainted on resize. No DOM measurement, no reflow.
 */
export function FeaturedSpread({
  property,
  weights,
  dark,
  onOpen,
}: {
  property: Property | null
  weights: Weights
  dark: boolean
  onOpen: () => void
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const width = useElementWidth(wrapRef)
  const fontsReady = useFontsReady()
  // Live readout for the "pretext lens": how many lines pretext just laid out.
  const [lens, setLens] = useState<{ lines: number; width: number }>({ lines: 0, width: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap || !property || width <= 0 || !fontsReady) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const c = readVars(wrap, [
      '--text', '--text-soft', '--muted', '--accent', '--accent-ink',
      '--surface-2', '--surface-3', '--border-strong', '--highlight', '--highlight-ink',
    ])
    const pad = width < 520 ? 18 : 26
    const innerW = width - pad * 2

    // --- Type scale (responsive) ---
    const titleSize = Math.max(22, Math.min(40, Math.round(width * 0.052)))
    const titleLH = Math.round(titleSize * 1.06)
    const bodySize = width < 520 ? 14 : 15
    const bodyLH = Math.round(bodySize * 1.55)
    const titleFont = fontString(600, titleSize, DISPLAY_FAMILY)
    const bodyFont = fontString(400, bodySize)
    const kickerFont = fontString(800, 11)
    const metaFont = fontString(600, 13)

    // --- Plate (the "photo") geometry ---
    const plateW = Math.round(Math.min(200, innerW * 0.44))
    const plateH = Math.round(plateW * 0.82)

    // --- Vertical rhythm ---
    const kickerY = pad
    const titleTop = kickerY + 20
    const titleLines = wrapLine(ctx, property.name, titleFont, innerW, 2)
    const titleBlockH = titleLines.length * titleLH
    const metaY = titleTop + titleBlockH + 10
    const bodyTop = metaY + 26
    const bodyMaxH = Math.max(plateH, bodyLH * 8)
    const heroH = bodyTop + bodyMaxH + pad

    // --- Hi-DPI sizing ---
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(heroH * dpr)
    canvas.style.height = `${heroH}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, heroH)

    // --- Kicker ---
    ctx.font = kickerFont
    ctx.fillStyle = c['--accent']
    ctx.textBaseline = 'alphabetic'
    ctx.save()
    ctx.translate(pad, kickerY + 11)
    drawTracked(ctx, 'FEATURED · TOP MATCH', 1.6)
    ctx.restore()

    // --- Title ---
    ctx.font = titleFont
    ctx.fillStyle = c['--text']
    titleLines.forEach((ln, i) => ctx.fillText(ln, pad, titleTop + i * titleLH + titleSize * 0.8))

    // --- Meta line ---
    ctx.font = metaFont
    ctx.fillStyle = c['--muted']
    ctx.fillText(`${property.neighborhood} · ${property.address}`, pad, metaY + 13)

    // --- Plate: a graphite "photo" with a faint iris glow + initials ---
    const plateX = pad
    const plateY = bodyTop
    roundRect(ctx, plateX, plateY, plateW, plateH, 18)
    const plateGrad = ctx.createLinearGradient(plateX, plateY, plateX, plateY + plateH)
    plateGrad.addColorStop(0, c['--surface-2'])
    plateGrad.addColorStop(1, c['--surface-3'])
    ctx.fillStyle = plateGrad
    ctx.fill()
    // soft iris glow bleeding from the top-left corner
    ctx.save()
    roundRect(ctx, plateX, plateY, plateW, plateH, 18)
    ctx.clip()
    const glow = ctx.createRadialGradient(
      plateX + plateW * 0.22, plateY + plateH * 0.16, 0,
      plateX + plateW * 0.22, plateY + plateH * 0.16, plateW * 0.95,
    )
    glow.addColorStop(0, c['--accent'])
    glow.addColorStop(1, 'transparent')
    ctx.globalAlpha = dark ? 0.3 : 0.16
    ctx.fillStyle = glow
    ctx.fillRect(plateX, plateY, plateW, plateH)
    ctx.restore()
    // hairline border
    roundRect(ctx, plateX + 0.5, plateY + 0.5, plateW - 1, plateH - 1, 17.5)
    ctx.lineWidth = 1
    ctx.strokeStyle = c['--border-strong']
    ctx.stroke()
    // initials
    ctx.fillStyle = c['--text-soft']
    ctx.font = fontString(800, Math.round(plateH * 0.34))
    ctx.textAlign = 'center'
    ctx.fillText(initials(property.name), plateX + plateW / 2, plateY + plateH / 2 + plateH * 0.12)
    ctx.textAlign = 'left'
    // match badge — the single iris "pop", lit with an accent glow
    const match = Math.round(weightedMatch(property, weights))
    const badgeR = 22
    const bx = plateX + plateW - badgeR - 12
    const by = plateY + badgeR + 12
    ctx.save()
    ctx.shadowColor = c['--accent']
    ctx.shadowBlur = 18
    ctx.beginPath()
    ctx.arc(bx, by, badgeR, 0, Math.PI * 2)
    ctx.fillStyle = c['--accent']
    ctx.fill()
    ctx.restore()
    ctx.fillStyle = c['--accent-ink']
    ctx.font = fontString(800, 16)
    ctx.textAlign = 'center'
    ctx.fillText(String(match), bx, by + 5)
    ctx.font = fontString(700, 7)
    ctx.globalAlpha = 0.7
    ctx.fillText('MATCH', bx, by + 14)
    ctx.globalAlpha = 1
    ctx.textAlign = 'left'

    // --- Narrative flowing AROUND the plate, with pretext-exact highlights ---
    // The two figures a renter actually decides on get a yellow highlighter
    // swipe wherever they land — pretext owns the line geometry, so the swipe
    // tracks the words precisely even as the prose rewraps around the plate.
    const marks: string[] = []
    const rentStr = formatRent(property.rent_min, property.rent_max)
    if (rentStr && rentStr !== '—') marks.push(rentStr)
    if (property.commute_transit_min != null) marks.push(`${Math.round(property.commute_transit_min)} minutes`)

    const res = flowParagraph(ctx, narrative(property), bodyFont, {
      x: pad,
      y: bodyTop,
      colWidth: innerW,
      lineHeight: bodyLH,
      color: c['--text-soft'] || c['--text'],
      obstacle: { width: plateW, height: plateH + 6, gap: 18 },
      maxHeight: bodyMaxH,
      marks,
      highlight: c['--highlight'],
      highlightInk: c['--highlight-ink'],
      fontSizePx: bodySize,
    })
    setLens({ lines: res.lines, width: Math.round(width) })
  }, [property, weights, dark, width, fontsReady])

  if (!property) return null

  return (
    <div ref={wrapRef} className="card exp-rise relative overflow-hidden" style={{ borderRadius: 22, padding: 0 }}>
      <canvas
        ref={canvasRef}
        className="exp-canvas"
        role="img"
        aria-label={`Featured: ${property.name}`}
        style={{ cursor: 'pointer' }}
        onClick={onOpen}
      />
      {lens.lines > 0 && (
        <div
          className="exp-lens absolute exp-rise"
          style={{ right: 14, top: 14 }}
          title={`These ${lens.lines} lines were laid out around the photo by pretext — pure arithmetic, no DOM, no reflow. Resize the window to watch it recompute live; the yellow marks the figures that matter, highlighted exactly in place.`}
        >
          <span className="exp-lens__dot" aria-hidden />
          pretext&nbsp;·&nbsp;<b>{lens.lines}</b>&nbsp;lines&nbsp;·&nbsp;<b>{lens.width}</b>px&nbsp;·&nbsp;<b>0</b>&nbsp;reflows
        </div>
      )}
      <button
        onClick={onOpen}
        className="btn absolute"
        style={{ right: 14, bottom: 14, background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        Read the full spread <ArrowUpRight size={15} />
      </button>
    </div>
  )
}

/** Greedy single-property title wrap using canvas measureText (short text only). */
function wrapLine(ctx: CanvasRenderingContext2D, text: string, font: string, maxWidth: number, maxLines: number): string[] {
  ctx.font = font
  const words = text.split(/\s+/)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (ctx.measureText(next).width > maxWidth && cur) {
      lines.push(cur)
      cur = w
      if (lines.length === maxLines - 1) break
    } else {
      cur = next
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur)
  // If we truncated, ellipsize the last line.
  const consumed = lines.join(' ').split(/\s+/).length
  if (consumed < words.length && lines.length) lines[lines.length - 1] = lines[lines.length - 1].replace(/[\s.]+$/, '') + '…'
  return lines
}

/** Draw letter-spaced text (canvas has no native letter-spacing pre-2023 everywhere). */
function drawTracked(ctx: CanvasRenderingContext2D, text: string, tracking: number) {
  let x = 0
  for (const ch of text) {
    ctx.fillText(ch, x, 0)
    x += ctx.measureText(ch).width + tracking
  }
}
