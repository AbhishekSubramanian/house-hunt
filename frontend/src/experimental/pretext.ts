/**
 * Thin helpers around @chenglou/pretext — a reflow-free text measurement & layout
 * library. See docs/PRETEXT_EXPLAINED.md for the "why".
 *
 * Two ways we use it:
 *   1. Canvas (exact): `flowParagraph` paints a paragraph that wraps AROUND a
 *      rectangle (the photo) using pretext's variable-width line ranges.
 *   2. DOM (pre-measured): `measureBlurb` returns the exact line breaks/height a
 *      blurb will occupy BEFORE paint, so cards reserve precise space (no layout
 *      shift) and truncate on real line boundaries instead of a guessed clamp.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  layout,
  layoutNextLineRange,
  materializeLineRange,
  prepare,
  prepareWithSegments,
} from '@chenglou/pretext'
import type { LayoutCursor } from '@chenglou/pretext'

/** The font family string we measure AND render with (kept identical on purpose). */
export const FONT_FAMILY = "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"

/** Editorial serif used for display headings (canvas + DOM stay in sync). */
export const DISPLAY_FAMILY = "'Fraunces Variable', 'Fraunces', 'Iowan Old Style', Georgia, serif"

/** Build a CSS font shorthand usable by both `ctx.font` and pretext. */
export function fontString(weight: number, sizePx: number, family = FONT_FAMILY): string {
  return `${weight} ${sizePx}px ${family}`
}

/**
 * Resolves once the page's web fonts are loaded, so canvas measurement matches
 * DOM rendering (the #1 source of "my measurement is slightly off").
 */
export function useFontsReady(): boolean {
  const [ready, setReady] = useState<boolean>(() =>
    typeof document !== 'undefined' && 'fonts' in document ? (document.fonts as FontFaceSet).status === 'loaded' : true,
  )
  useEffect(() => {
    if (ready || typeof document === 'undefined' || !('fonts' in document)) return
    let live = true
    ;(document.fonts as FontFaceSet).ready.then(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [ready])
  return ready
}

/** Observe an element's content-box width (for re-laying-out the canvas on resize). */
export function useElementWidth<T extends HTMLElement>(ref: React.RefObject<T | null>): number {
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect
      if (cr) setW(cr.width)
    })
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [ref])
  return w
}

export interface MeasuredBlurb {
  /** The visible lines (already truncated to `maxLines`). */
  lines: string[]
  /** Joined text safe to drop into a normal-wrapping <p> at the same width. */
  text: string
  /** True when the source text didn't fully fit and was cut. */
  clipped: boolean
  /** Exact reserved height in px (lineCount * lineHeight). */
  height: number
}

/**
 * Pre-measure a blurb with pretext: returns the exact lines that fit, a clipped
 * flag, and the precise height to reserve. DOM-free, reflow-free.
 */
export function measureBlurb(
  text: string,
  font: string,
  maxWidth: number,
  lineHeightPx: number,
  maxLines: number,
): MeasuredBlurb {
  const clean = text.trim()
  if (!clean || maxWidth <= 0) {
    return { lines: [], text: '', clipped: false, height: 0 }
  }
  const prepared = prepareWithSegments(clean, font)
  const lines: string[] = []
  let cursor: LayoutCursor = { segmentIndex: 0, graphemeIndex: 0 }
  let clipped = false
  while (true) {
    const range = layoutNextLineRange(prepared, cursor, maxWidth)
    if (range === null) break
    if (lines.length >= maxLines) {
      clipped = true
      break
    }
    lines.push(materializeLineRange(prepared, range).text.replace(/\s+$/, ''))
    cursor = range.end
  }
  let joined = lines.join(' ')
  if (clipped && joined) {
    // Trim a hair so the ellipsis fits on the last line.
    joined = joined.replace(/[\s,.;:]+$/, '') + '…'
  }
  return {
    lines,
    text: joined,
    clipped,
    height: Math.max(lines.length, 0) * lineHeightPx,
  }
}

/** Quick height-only measurement (e.g. to reserve space). */
export function measureHeight(text: string, font: string, maxWidth: number, lineHeightPx: number): number {
  const clean = text.trim()
  if (!clean || maxWidth <= 0) return 0
  return layout(prepare(clean, font), maxWidth, lineHeightPx).height
}

/** React hook wrapper around `measureBlurb`, recomputed when inputs change. */
export function useMeasuredText(
  text: string,
  font: string,
  maxWidth: number,
  lineHeightPx: number,
  maxLines: number,
  fontsReady: boolean,
): MeasuredBlurb {
  return useMemo(
    () => (fontsReady && maxWidth > 0 ? measureBlurb(text, font, maxWidth, lineHeightPx, maxLines) : { lines: [], text: '', clipped: false, height: 0 }),
    [text, font, maxWidth, lineHeightPx, maxLines, fontsReady],
  )
}

export interface Obstacle {
  /** Width (px from the left of the column) the obstacle occupies. */
  width: number
  /** Vertical extent (px from `startY`) the obstacle occupies. */
  height: number
  /** Horizontal gutter between the obstacle and the text. */
  gap: number
}

/** Path-only rounded rect (caller decides fill/stroke). */
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

export interface FlowResult {
  /** Total painted height in px. */
  height: number
  /** Number of lines pretext laid out (drives the live "lens" readout). */
  lines: number
}

/**
 * Paint a paragraph on a canvas, flowing it AROUND a left-aligned obstacle (the
 * photo). While the baseline is within the obstacle, lines are laid out at a
 * reduced width and shifted right; below it they use the full column. This is
 * pretext's variable-width line-range API doing real off-DOM layout.
 *
 * If `marks` is given, each exact substring that lands on a line gets a yellow
 * "highlighter" swipe painted behind it and is re-inked on top — so the figures
 * that matter stay highlighted in place no matter how the prose rewraps. Because
 * pretext owns the line geometry (including the variable width beside the
 * obstacle), the swipes track the words precisely with zero DOM and zero reflow.
 */
export function flowParagraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  opts: {
    x: number
    y: number
    colWidth: number
    lineHeight: number
    color: string
    obstacle?: Obstacle
    maxHeight?: number
    marks?: string[]
    highlight?: string
    highlightInk?: string
    fontSizePx?: number
  },
): FlowResult {
  const clean = text.trim()
  if (!clean) return { height: 0, lines: 0 }
  ctx.font = font
  ctx.textBaseline = 'alphabetic'
  const prepared = prepareWithSegments(clean, font)
  const ascentApprox = opts.lineHeight * 0.72
  const markH = (opts.fontSizePx ?? opts.lineHeight / 1.5) * 1.04
  const marks = (opts.marks ?? []).filter(Boolean)
  let cursor: LayoutCursor = { segmentIndex: 0, graphemeIndex: 0 }
  let y = 0
  let lineCount = 0
  const obW = opts.obstacle ? opts.obstacle.width + opts.obstacle.gap : 0
  const obH = opts.obstacle ? opts.obstacle.height : 0
  while (true) {
    if (opts.maxHeight != null && y + opts.lineHeight > opts.maxHeight) break
    const besideObstacle = y < obH
    const avail = besideObstacle ? opts.colWidth - obW : opts.colWidth
    const lineX = besideObstacle ? opts.x + obW : opts.x
    const range = layoutNextLineRange(prepared, cursor, avail)
    if (range === null) break
    const line = materializeLineRange(prepared, range)
    const baseline = opts.y + y + ascentApprox

    // 1) highlighter swipes behind any key figures that landed on this line
    if (marks.length && opts.highlight) {
      ctx.fillStyle = opts.highlight
      for (const m of marks) {
        const idx = line.text.indexOf(m)
        if (idx < 0) continue
        const prefixW = ctx.measureText(line.text.slice(0, idx)).width
        const tokenW = ctx.measureText(m).width
        roundRectPath(ctx, lineX + prefixW - 3, baseline - markH * 0.8, tokenW + 6, markH, 3)
        ctx.fill()
      }
    }

    // 2) the line in body color
    ctx.fillStyle = opts.color
    ctx.fillText(line.text, lineX, baseline)

    // 3) re-ink highlighted tokens so they read on the yellow
    if (marks.length && opts.highlight && opts.highlightInk) {
      ctx.fillStyle = opts.highlightInk
      for (const m of marks) {
        const idx = line.text.indexOf(m)
        if (idx < 0) continue
        const prefixW = ctx.measureText(line.text.slice(0, idx)).width
        ctx.fillText(m, lineX + prefixW, baseline)
      }
    }

    y += opts.lineHeight
    lineCount += 1
    cursor = range.end
  }
  return { height: y, lines: lineCount }
}
