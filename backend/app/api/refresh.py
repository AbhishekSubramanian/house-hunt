"""Live refresh endpoint: re-runs the ingest pipeline (live API + scrape + rescore)."""

from __future__ import annotations

import threading

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from ..database import get_db
from ..schemas import RefreshResponse
from ..services.pipeline import run_pipeline

router = APIRouter(prefix="/api", tags=["refresh"])

# Single-flight guard so concurrent clicks don't run overlapping pipelines.
_refresh_lock = threading.Lock()


@router.post("/refresh", response_model=RefreshResponse)
async def refresh(
    db: Session = Depends(get_db),
    live: bool = Query(True, description="Fetch live RentCast listings (if key set)"),
    scrape: bool = Query(True, description="Scrape apartments.com search results"),
):
    if not _refresh_lock.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="A refresh is already in progress")
    try:
        result = await run_in_threadpool(run_pipeline, db, live, scrape)
    finally:
        _refresh_lock.release()
    return RefreshResponse(**result)
