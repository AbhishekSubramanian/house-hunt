"""Quick read-only inspection of the seeded database (dev utility)."""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
DB = BACKEND_DIR / "data" / "house_hunt.db"


def main() -> int:
    c = sqlite3.connect(DB)
    rows = c.execute(
        """
        SELECT name, round(commute_transit_min,1), round(commute_drive_min,1),
               json_extract(transit_detail,'$.method'), rent_min,
               round(safety_score,0), round(pest_score,0), round(match_score,1), is_shortlisted
        FROM properties ORDER BY commute_transit_min
        """
    ).fetchall()
    print(f"{'name':30} {'transit':>7} {'drive':>6} {'method':16} {'rent':>5} {'safe':>4} {'pest':>4} {'match':>6} short")
    for r in rows:
        star = "*" if r[8] else ""
        print(f"{(r[0] or '')[:29]:30} {r[1]:>7} {r[2]:>6} {str(r[3])[:15]:16} {r[4]:>5} {r[5]:>4} {r[6]:>4} {r[7]:>6}  {star}")
    print(f"\nTotal: {len(rows)} properties")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
