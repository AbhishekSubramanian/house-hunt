# Experimental UI — Plan & Decisions

> Companion to `pre-text-form.txt`. This is the design/implementation contract for the
> experimental "Prospect" UI: a second, opt-in presentation of House Hunt that keeps
> **all** existing logic and functionality but reimagines the surface around
> [`@chenglou/pretext`](https://github.com/chenglou/pretext) — a reflow-free text
> measurement & layout library. (See `docs/PRETEXT_EXPLAINED.md` for how pretext works.)

---

## 1. The questions I asked & the answers

| # | Question | Answer |
|---|----------|--------|
| 1 | What single thing should make this genuinely different from Zillow / apartments.com? | A **hybrid** of: (2) commute-first time-band layout, (3) a trade-off explorer, and (4) a transparency/methodology layer — rendered with editorial, pretext-typeset technique. |
| 2 | Color scheme (prompt suggested orange/yellow)? | **Marigold & Ink** — marigold `#F5A524` + ember `#FF7A1A` on warm ink `#0B0A08` / cream paper `#FBF7EE`, warm taupe muted. |
| 3 | How should pretext actually be used (not decorative)? | **Both** — a real `<canvas>` hero laid out entirely by pretext (text flows around the photo), **and** a feed whose DOM cards are pre-measured by pretext for shift-free, perfectly-fit text. |
| 4 | How prominent should the teaching content be? | **Not on the site.** A standalone markdown explainer (`docs/PRETEXT_EXPLAINED.md`) for the owner's learning. |

### Why these make it genuinely different
Zillow/apartments.com optimize for **price-first card grids** and hide their methodology.
House Hunt's experimental surface instead:
- **Leads with commute** (the cost you pay every single day), grouping homes into time bands.
- **Names the trade-offs** explicitly ("vs MARFA: +$120/mo, −8 min, +safety") instead of pretending every result is equally good.
- **Shows its work** — every score and commute number carries its method and confidence.
- **Reads like an editorial spread**, not a spreadsheet — made practical by pretext's exact text layout.

---

## 2. Non-negotiable constraints

1. **Non-breaking.** The classic teal UI is untouched in behavior. The experimental UI is *additive*, reached by a toggle, and reuses the same data/query/scoring/filter logic.
2. **Functional parity.** Search, filters (rent, beds, neighborhood, amenities, commute, safety/pest floors, qualifying-only, shortlist-only), live weight tuning, sort, favorites/shortlist (shared `localStorage`), detail view with full score breakdown, **map**, **insights**, refresh, and CSV export are all reachable.
3. **Theme isolation.** Marigold & Ink is scoped under a `.exp` wrapper by redefining the existing CSS custom properties (`--accent`, `--surface`, …). Embedded components (MapView, Insights) inherit it for free; the classic UI's `:root`/`.dark` values are never modified.
4. **Shared dark mode.** The global `dark` toggle is reused so Leaflet's dark tiles keep working; Marigold dark values live under `.dark .exp`.

---

## 3. Architecture

```
frontend/src/
├── App.tsx                     + uiMode state (localStorage 'hh:ui'); early-returns ExperimentalApp
├── components/Header.tsx       + optional onEnterExperimental prop (the toggle lives here)
└── experimental/
    ├── ExperimentalApp.tsx     orchestration: same hooks (useMeta/useListings/useRefresh),
    │                           filters/weights/sort/favorites/search state, view switch
    ├── ExpHeader.tsx           brand, search, view switch (Feed/Map/Insights), refresh, export,
    │                           dark toggle, "Back to classic"
    ├── UiModeToggle.tsx        the fun animated Classic⇄Experimental pill (used in both headers)
    ├── ExpFilters.tsx          full filter + weight tuner (reuses lib logic, marigold styling)
    ├── FeaturedSpread.tsx      THE canvas hero — pretext lays out a narrative that flows
    │                           around the photo; re-measures on resize; zero DOM reflow
    ├── CommuteBands.tsx        groups visible homes into ≤45 / 45–55 / 55+ min bands
    ├── ProspectCard.tsx        DOM card whose blurb is pre-measured by pretext (exact line
    │                           count → reserved height → no layout shift, clean truncation)
    ├── ProspectDetail.tsx      detail drawer: score breakdown + transparency essay + trade-offs
    ├── pretext.ts              helpers: canonical font strings, hi-DPI canvas draw with
    │                           flow-around-rect, useMeasuredText hook, font-ready gate
    └── narrative.ts            builds prose blurbs from Property data + computes trade-offs
```

### Data flow
`ExperimentalApp` owns the same state shape as `App.tsx` and calls the identical hooks and
`sortProperties` / `weightedMatch`. The only differences are presentation components. This
guarantees ranking, filtering, and scoring stay byte-for-byte consistent with the classic UI.

---

## 4. How pretext is used (concretely)

- **FeaturedSpread (canvas, exact):** `prepareWithSegments(narrative, font)` then a
  variable-width flow loop (`layoutNextLineRange` → `materializeLineRange`) that narrows the
  available width while `y` is beside the photo, so the paragraph wraps *around* the image.
  Rendered with `ctx.fillText` on a `devicePixelRatio`-scaled canvas, re-run on container
  resize via `ResizeObserver`. No `getBoundingClientRect`, no reflow.
- **ProspectCard (DOM, pre-measured):** `prepare(blurb, font)` + `layout(prepared, width, lh)`
  gives the exact rendered height and line count *before paint*, so the card reserves precise
  space (no jump when fonts/images load) and truncates at a real line boundary instead of a
  guessed CSS `line-clamp`.
- **Font consistency:** Inter variable is imported in `main.tsx` and we gate measurement on
  `document.fonts.ready`, so canvas measurement matches DOM rendering.

---

## 5. Color tokens (Marigold & Ink)

| Token | Light | Dark |
|-------|-------|------|
| `--accent` | `#E0860B` (marigold, AA on paper) | `#F5A524` |
| `--accent-2` | `#FF7A1A` (ember) | `#FF8A33` |
| paper/`--bg` | `#FBF7EE` | `#0B0A08` |
| `--surface` | `#FFFDF8` | `#15120D` |
| `--text` | `#1A150E` | `#F4ECDD` |
| `--muted` | `#8A7E6B` (warm taupe) | `#A89A82` |

Type: Inter for UI; the canvas spread uses a slightly larger, looser editorial setting.

---

## 6. Acceptance checklist

- [ ] Toggle in classic header opens experimental UI; "Back to classic" returns. Choice persists.
- [ ] Classic UI visually + behaviorally unchanged.
- [ ] Experimental UI: search, every filter, weight sliders, sort, favorites, detail, map,
      insights, refresh, CSV export all work and stay in sync with the same data.
- [ ] Canvas spread text genuinely flows around the photo and reflows correctly on resize.
- [ ] Cards show no layout shift; truncation lands on real line boundaries.
- [ ] `tsc -b && vite build` passes clean.
- [ ] Marigold theme does not leak into the classic UI.
```
