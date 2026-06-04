# Understanding `pretext` (by Cheng Lou)

A from-first-principles explainer of the library powering the experimental UI, written for
your own learning. Repo: <https://github.com/chenglou/pretext> · package: `@chenglou/pretext`.

---

## 1. The one-sentence version

**pretext measures and lays out multiline text *without touching the DOM*** — it tells you,
ahead of paint, exactly how wide/tall a block of text will be and where every line breaks,
using the browser's own font engine (via a `<canvas>`) as the source of truth.

---

## 2. The problem it solves: layout reflow

To answer "how tall is this paragraph at 320px wide?", web developers normally do something
like read `element.offsetHeight` or `element.getBoundingClientRect()`. The catch:

- The browser keeps a **render tree**. When you change content/size and then *read* a
  geometric property, the browser must **synchronously recompute layout** to give you an
  honest answer. This is **reflow** (a.k.a. layout/relayout).
- Reflow is **one of the most expensive things a browser does**, and worse, interleaving
  *writes then reads then writes* causes **layout thrashing** — many forced reflows in one
  frame, tanking your frame budget and causing jank.

So the moment you need to *know* a text's size before you commit to a layout (virtualized
lists, shrink-to-fit boxes, masonry, "does this overflow?", avoiding content-load jumps),
the DOM forces you into the slow, reflow-triggering path.

> From the README: *"Pretext side-steps the need for DOM measurements (e.g.
> `getBoundingClientRect`, `offsetHeight`), which trigger layout reflow, one of the most
> expensive operations in the browser."*

---

## 3. The key insight

The browser already exposes its real text shaper in a place that **doesn't** require the DOM
or trigger reflow: the **Canvas 2D API's `measureText()`**. `pretext` builds a complete
line-breaking + layout engine *on top of* canvas measurement, so it gets browser-accurate
glyph widths while staying entirely off the render tree. It's pure arithmetic after the
glyphs are measured once.

---

## 4. How it works — the two phases

pretext deliberately splits expensive analysis from cheap repeated layout:

### Phase 1 — `prepare(text, font)` (do once)
- **Normalize** whitespace according to the chosen `white-space` mode (`normal` vs `pre-wrap`).
- **Segment** the text into units, respecting **grapheme clusters** (so emoji 🚀 and combined
  characters aren't split), **Unicode line-break opportunities** (UAX #14 — where you're
  *allowed* to break), **bidi levels** for RTL scripts (Arabic, Hebrew), and CJK rules
  (`word-break: keep-all`).
- **Measure** each segment's advance width once via canvas, and cache it.

The result is an opaque, branded `PreparedText` — a bag of cached widths and break metadata.

### Phase 2 — `layout(prepared, maxWidth, lineHeight)` (do as often as you like)
- Pure **arithmetic** over the cached widths: greedily pack segments into lines up to
  `maxWidth`, breaking only at allowed opportunities, and count lines.
- Returns `{ lineCount, height }`. **No canvas, no DOM, no reflow** — so you can call it on
  every resize tick, for thousands of items, basically for free.

This separation is the whole trick: *pay for shaping once, re-flow geometry infinitely cheaply.*

---

## 5. The API you'll actually touch

```ts
import { prepare, layout, prepareWithSegments, layoutWithLines,
         layoutNextLineRange, materializeLineRange } from '@chenglou/pretext'

// A) Just need the size? (e.g. reserve exact height so content never jumps)
const prepared = prepare('AGI 春天到了. بدأت الرحلة 🚀', '16px Inter')
const { height, lineCount } = layout(prepared, 320, 20)

// B) Need the actual broken lines? (e.g. paint them yourself on a canvas)
const ps = prepareWithSegments('Long paragraph…', '16px Inter')
const { lines } = layoutWithLines(ps, 320, 24)
for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i].text, 0, i * 24)

// C) Variable width per line? (THE flow-around-an-image trick — used in our canvas hero)
let cursor = { segmentIndex: 0, graphemeIndex: 0 }
let y = 0
while (true) {
  const width = y < image.bottom ? columnWidth - image.width : columnWidth // narrower beside the photo
  const range = layoutNextLineRange(ps, cursor, width)
  if (range === null) break
  const line = materializeLineRange(ps, range)
  ctx.fillText(line.text, y < image.bottom ? image.width : 0, y)
  y += lineHeight
  cursor = range.end
}
```

There's also a `@chenglou/pretext/rich-inline` entry point (`prepareRichInline`,
`layoutNextRichInlineLineRange`, …) for a single run that **mixes fonts and atomic inline
elements** (e.g. an icon or a bold price chip flowing inside justified body text).

### Font strings
The `font` argument is a **CSS font shorthand** (`'600 16px Inter'`). pretext sets it on a
canvas context to measure. The golden rule: **measure with the exact same font string you
render with**, and wait for `document.fonts.ready` so the real (not fallback) font is loaded —
otherwise measurement and paint can disagree.

---

## 6. What it unlocks (why it's a big deal)

- **Virtualization without estimates.** Real heights for off-screen rows → no guessed
  `estimatedItemSize`, no scroll-position drift, no shimmer when a row mounts.
- **Shrink-to-fit / intrinsic sizing.** Compute the natural width a label needs
  (`measureNaturalWidth`) without rendering it.
- **Zero layout shift (CLS).** Reserve exact space before async content/fonts arrive.
- **Overflow checks at build/dev time.** "Will this string clip in this box?" answered without
  rendering.
- **Custom renderers.** Canvas/SVG/WebGL text that wraps *correctly*, including RTL, CJK,
  emoji, soft hyphens, and letter-spacing — things naive `measureText` loops get wrong.

---

## 7. How *this* project uses it

| Where | Mode | What pretext does |
|-------|------|-------------------|
| `experimental/FeaturedSpread.tsx` | **Canvas (exact)** | Lays out a property's narrative so it **flows around the photo** (the variable-width loop in §5C), repainted on resize via `ResizeObserver`. Pure off-DOM layout. |
| `experimental/ProspectCard.tsx` | **DOM (pre-measured)** | Calls `layout()` to know the blurb's exact line count/height *before paint*, so each card reserves precise space (no jump) and truncates on a real line boundary instead of a guessed CSS clamp. |
| `experimental/pretext.ts` | helpers | Canonical font strings, hi-DPI canvas scaling, a `font-ready` gate, and a tiny `useMeasuredText` React hook. |

---

## 8. Mental model to keep

> The DOM makes you *render to measure*. pretext lets you *measure to render*.

Everything good flows from that inversion: do the browser-accurate shaping once, off the
render tree, then treat layout as cheap math you can run whenever and wherever you want.

---

## 9. Caveats & gotchas

- **Font load timing** is the #1 source of "my measurement is slightly off" — gate on
  `document.fonts.ready` and re-measure if fonts change.
- pretext gives you **geometry**, not pixels — *you* still paint (canvas/SVG) or hand sizes to
  the DOM. For the canvas path you also handle baselines (`textBaseline`) and `devicePixelRatio`.
- `letterSpacing`, `whiteSpace`, and `wordBreak` must **match** between measure and render.
- It measures **text**; it is not a full CSS box-model engine (no padding/border/flex). You
  compose those yourself around the measured text block.
- Call `clearCache()` if you churn through many one-off fonts to avoid unbounded caching.
