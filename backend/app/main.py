"""FastAPI application entry point."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import __version__
from .api import listings, meta, refresh
from .config import settings
from .database import Base, engine

# In production the multi-stage Docker build copies the compiled React app here.
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend_dist"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Create tables if they do not exist (the seed script populates data).
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.app_name,
    version=__version__,
    description="Apartment finder near the Verizon Las Colinas office, ranked by DART public-transit commute.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(listings.router)
app.include_router(meta.router)
app.include_router(refresh.router)


@app.get("/api/health", tags=["meta"])
def health() -> dict:
    return {"status": "ok", "app": settings.app_name, "version": __version__}


# Serve the built single-page app from the same origin when it is present
# (production image). API routes and /docs are registered above and take
# precedence; this mount handles "/" and static assets. In local dev the
# directory is absent, so we expose a small JSON index instead and the React
# app is served by the Vite dev server (which proxies /api here).
if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
else:

    @app.get("/", tags=["meta"])
    def root() -> dict:
        return {
            "name": settings.app_name,
            "docs": "/docs",
            "endpoints": ["/api/listings", "/api/listings/{id}", "/api/meta", "/api/refresh", "/api/export.csv"],
        }
