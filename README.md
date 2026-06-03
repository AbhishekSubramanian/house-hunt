# House Hunt — Verizon Las Colinas Apartment Finder

A full-stack web app that helps you choose the best apartment to rent near the
**Verizon Corporate Office (600 Hidden Ridge, Irving, TX 75038)**, optimizing for
**public-transit commute**, **affordability (≤ $1,600)**, **safety**, and **pest-free** living.

It pairs a curated, hand-verified dataset of real Las Colinas / Valley Ranch /
Irving communities with a from-scratch **DART transit commute engine**, a
weighted **match score** you can re-tune live, an **interactive map**, **insights
charts**, and a **live refresh** pipeline for fresher listings.

![stack](https://img.shields.io/badge/backend-FastAPI-009688) ![stack](https://img.shields.io/badge/frontend-React%20+%20Vite-646cff) ![stack](https://img.shields.io/badge/map-Leaflet%20+%20OSM-77b829) ![stack](https://img.shields.io/badge/transit-DART%20GTFS-eb6e1f)

---

## Highlights

- **Curated dataset of 33 real communities** (incl. all six shortlisted: Hyde Park at
  Valley Ranch, Summer Gate, The Ava and Aria, The Stella, MARFA, Rochelle Plaza),
  each with verified address, geocoded coordinates, rent range, beds, amenities and
  security features.
- **Key-free transit commute engine** built from DART's public **GTFS** feed using a
  backward **Connection Scan Algorithm** ("latest departure to arrive by 9:00 AM"),
  plus driving (OSRM) and walk-to-stop modeling — all cached for offline use.
- **Live, tunable match score.** Drag sliders for Commute / Affordability / Safety /
  Pest-free / Ratings and the whole list, map, and charts re-rank instantly (client-side).
- **Rich filtering:** rent, bedrooms, neighborhood, max commute, safety & pest floors,
  must-have amenities, shortlist-only, search.
- **Beautiful, responsive UI** with light/dark themes, an interactive Leaflet map
  (scored markers, office + station highlights, hover/selection sync), a detail drawer
  with full **score breakdowns**, and an **Insights** dashboard (rent-vs-commute scatter,
  rent-by-neighborhood bars).
- **Live refresh** that re-runs the ingest pipeline (optional RentCast API + optional
  apartments.com scrape) and re-scores everything, with toast notifications.
- **CSV / GeoJSON export.**

---

## Architecture

```
house-hunt/
├── backend/                  FastAPI + SQLAlchemy (SQLite) + transit engine
│   ├── app/
│   │   ├── main.py           App entry (CORS, routers, lifespan table-create)
│   │   ├── config.py         Single source of truth (coords, model params, sources)
│   │   ├── models.py         Property ORM model
│   │   ├── schemas.py        Pydantic response schemas
│   │   ├── api/              listings · meta · refresh endpoints
│   │   └── services/
│   │       ├── commute/      GTFS loader · CSA router · commute engine
│   │       ├── sources/      curated · rentcast · scraper
│   │       ├── scoring.py    commute/rent/safety/pest/match heuristics
│   │       ├── geocode.py    Nominatim geocoder (cached)
│   │       └── pipeline.py   fetch → dedup → geocode → commute → score → upsert
│   ├── data/curated_listings.json   the verified dataset
│   └── scripts/
│       ├── seed.py           build commute cache + DB
│       ├── geocode_curated.py  bake coordinates into the dataset (US Census + OSM)
│       └── inspect_db.py     dev utility
└── frontend/                 React 19 + Vite + Tailwind v4 + react-leaflet + recharts
    └── src/
        ├── App.tsx           orchestration + state
        ├── components/       Header · FilterSidebar · ListingCard · ListingDetail · MapView · Insights
        ├── hooks/useData.ts  TanStack Query hooks
        └── lib/              api · types · scoring · formatting
```

---

## Quick start

### Prerequisites
- Python 3.11+ and Node 18+ (this repo was built/verified with Python 3.13 and Node with Vite 8).

### 1) Backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
# macOS/Linux:
# source .venv/bin/activate && pip install -r requirements.txt

# (Optional) bake/refresh coordinates into the curated dataset:
python scripts/geocode_curated.py

# Build the transit commute cache + SQLite database (downloads the DART GTFS feed once):
python scripts/seed.py

# Run the API:
python -m uvicorn app.main:app --reload --port 8000
```

The API is now at `http://127.0.0.1:8000` (interactive docs at `/docs`).

Useful seed flags:
- `--skip-gtfs` — reuse the cached commute results (fast re-seed).
- `--scrape` — also scrape apartments.com during seeding.
- `--live` — also pull RentCast listings (requires an API key, see below).

### 2) Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to the backend on port 8000, so no
CORS/config is needed in development.

### 3) (Optional) Live listings via RentCast
Copy `backend/.env.example` to `backend/.env` and set `RENTCAST_API_KEY=...`
(free tier: ~50 calls/month at <https://app.rentcast.io/app/api>). The **Refresh**
button and `--live` flag will then include live listings.

---

## How the commute engine works

The hardest part of doing this *accurately without a paid Maps API* is public-transit
timing. The engine:

1. Downloads DART's **GTFS** schedule feed (cached locally).
2. Filters to a weekday morning window and builds a connection list + walking
   "footpaths" between nearby stops.
3. Runs a **backward Connection Scan Algorithm** seeded at the office/Hidden Ridge
   Station — computing, for every reachable stop, the **latest you could depart and
   still arrive by 9:00 AM**. This is cached to `data/cache/`.
4. For each apartment it finds the best walkable reachable stop and returns
   `walk-to-stop + transit` as the door-to-door time; driving time comes from OSRM
   (with a haversine fallback).

**Honest limitation & safeguard:** a from-scratch GTFS router over a sparse suburban
network occasionally finds only circuitous paths for transit-poor origins. When a
computed transit time is implausibly high relative to driving (a routing artifact),
the engine transparently falls back to a **driving-based estimate** and labels it
`estimate_capped` ("Limited direct transit; time estimated from driving distance") so
the number stays realistic and the methodology is visible in the detail drawer. Times
labeled `DART schedule routing` are true schedule-based results.

## How scores work

Each property gets sub-scores (0–100) that are combined into a weighted **match score**:

| Component | Source |
|---|---|
| **Commute** | door-to-door transit time vs. the 50–60 min target |
| **Affordability** | lowest available rent vs. the $1,600 cap |
| **Safety** | gated/controlled-access/surveillance/lighting signals + ratings |
| **Pest-free** | curated assessment (building age/renovation/reputation); refined from review text on refresh |
| **Ratings** | resident ratings when available (neutral prior otherwise) |

Default weights are `commute 0.40 · rent 0.25 · safety 0.15 · pest 0.10 · rating 0.10`,
and you can re-tune them live in the sidebar (recomputed client-side, no refetch).

### Data accuracy notes
- Rent ranges reflect publicly listed pricing at curation time and **change daily** —
  use **Refresh** for fresher numbers and always confirm with the leasing office.
- Coordinates are geocoded via the US Census geocoder with an OpenStreetMap fallback.
- Safety and pest scores are transparent heuristics/priors, not certified data.
- The apartments.com scraper is intentionally **defensive** and best-effort; it degrades
  gracefully if the site blocks or changes markup. The curated dataset is the reliable baseline.

---

## API reference (selected)

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | health check |
| GET | `/api/meta` | filter facets, ranges, office/station, status |
| GET | `/api/listings` | filtered/paginated/sorted listings |
| GET | `/api/listings/{id}` | single listing |
| GET | `/api/listings.geojson` | map features |
| GET | `/api/export.csv` | CSV export |
| POST | `/api/refresh?live=&scrape=` | re-run ingest pipeline + rescore |

Key `/api/listings` query params: `min_rent`, `max_rent`, `beds` (repeatable),
`neighborhood` (repeatable), `amenity` (repeatable, must-have-all), `max_commute`,
`min_safety`, `min_pest`, `qualifying_only`, `search`, `sort`
(`match|commute|rent|safety|pest|name`), `order`, `limit`, `offset`.

---

## Tech stack
- **Backend:** FastAPI, SQLAlchemy 2, Pydantic v2, pandas/numpy (GTFS), httpx, BeautifulSoup.
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query, react-leaflet/Leaflet, Recharts, lucide-react.
- **Data:** DART GTFS, OpenStreetMap/Nominatim + US Census geocoder, OSRM, RentCast (optional).
