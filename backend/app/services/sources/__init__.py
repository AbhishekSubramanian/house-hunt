"""Pluggable listing sources: curated baseline, RentCast live API, and a scraper.

Each source exposes ``fetch() -> list[dict]`` returning normalized property
dicts.  Sources fail soft: any error yields an empty list plus a log message so
the pipeline can continue with whatever data is available.
"""
