"""
Scoring engine for SafeNest communities.

Formula:
  raw_score = Σ weight(severity) × e^(-ln2/HALF_LIFE × days_ago)
  per_capita = raw_score / (population_est / 1000)
  score_0_100 = clamp(100 × (1 - per_capita / (2 × citywide_baseline)), 0, 100)

Severity weights: violent=5, property=2, qol=1, exclude=0
Recency decay: 90-day half-life (score halves every 90 days)
Normalization: per 1,000 residents vs citywide baseline
"""

import logging
import math
import os
from datetime import datetime, timedelta, timezone
from typing import NamedTuple

from dotenv import load_dotenv
from sqlalchemy import create_engine, text

load_dotenv()
logger = logging.getLogger(__name__)

HALF_LIFE_DAYS: float = 90.0
DECAY_LAMBDA: float = math.log(2) / HALF_LIFE_DAYS

SEVERITY_WEIGHTS: dict[str, int] = {
    "violent": 5,
    "property": 2,
    "qol": 1,
    "exclude": 0,
}

# Tallahassee city population estimate (used for citywide baseline denominator)
CITY_POPULATION: int = 200_000


class CommunityResult(NamedTuple):
    community_id: int
    raw_score: float
    per_capita: float
    score: float
    grade: str
    incident_count: int
    violent_count: int
    property_count: int
    qol_count: int


# ---------------------------------------------------------------------------
# Pure functions — tested in isolation
# ---------------------------------------------------------------------------

def decay_weight(days_ago: float) -> float:
    """Exponential decay weight for an incident that occurred `days_ago` days back."""
    return math.exp(-DECAY_LAMBDA * days_ago)


def severity_weight(severity_class: str) -> int:
    return SEVERITY_WEIGHTS.get(severity_class, 0)


def score_from_per_capita(per_capita: float, citywide_baseline: float) -> float:
    """Map per-capita weighted rate → 0-100 score (higher = safer)."""
    if citywide_baseline <= 0:
        return 100.0
    ratio = per_capita / (2.0 * citywide_baseline)
    return max(0.0, min(100.0, 100.0 * (1.0 - ratio)))


def grade_from_score(score: float) -> str:
    if score >= 90:
        return "A"
    if score >= 80:
        return "B"
    if score >= 70:
        return "C"
    if score >= 60:
        return "D"
    return "F"


def per_capita_rate(raw_score: float, population: int) -> float:
    """Weighted incident rate per 1,000 residents."""
    if population <= 0:
        return 0.0
    return raw_score / (population / 1000.0)


# ---------------------------------------------------------------------------
# DB queries
# ---------------------------------------------------------------------------

# Compute weighted-decayed incident score for every community in one pass.
# Uses ST_DWithin on geography (meters) when community has no polygon.
_COMMUNITY_SCORES_SQL = text("""
WITH scored_incidents AS (
    SELECT
        i.id,
        i.geom,
        i.severity_class,
        i.occurred_at,
        CASE i.severity_class::text
            WHEN 'violent'  THEN 5
            WHEN 'property' THEN 2
            WHEN 'qol'      THEN 1
            ELSE 0
        END
        * EXP(-0.693147 / :half_life * EXTRACT(EPOCH FROM (:now - i.occurred_at)) / 86400.0)
        AS weighted
    FROM incidents i
    WHERE i.geom IS NOT NULL
      AND i.severity_class IS NOT NULL
      AND i.severity_class != 'exclude'
      AND i.occurred_at >= :cutoff
),
community_agg AS (
    SELECT
        c.id                                                        AS community_id,
        c.population_est,
        COALESCE(SUM(si.weighted), 0)                              AS raw_score,
        COUNT(si.id) FILTER (WHERE si.severity_class = 'violent')  AS violent_count,
        COUNT(si.id) FILTER (WHERE si.severity_class = 'property') AS property_count,
        COUNT(si.id) FILTER (WHERE si.severity_class = 'qol')      AS qol_count,
        COUNT(si.id)                                               AS incident_count
    FROM communities c
    LEFT JOIN scored_incidents si ON
        (c.geom IS NOT NULL     AND ST_Within(si.geom, c.geom))
        OR
        (c.geom IS NULL         AND ST_DWithin(si.geom::geography, c.center::geography, c.radius_m))
    GROUP BY c.id, c.population_est
)
SELECT * FROM community_agg
""")

_CITYWIDE_BASELINE_SQL = text("""
SELECT
    COALESCE(SUM(
        CASE severity_class::text
            WHEN 'violent'  THEN 5
            WHEN 'property' THEN 2
            WHEN 'qol'      THEN 1
            ELSE 0
        END
        * EXP(-0.693147 / :half_life * EXTRACT(EPOCH FROM (:now - occurred_at)) / 86400.0)
    ), 0) AS citywide_raw
FROM incidents
WHERE geom IS NOT NULL
  AND severity_class IS NOT NULL
  AND severity_class != 'exclude'
  AND occurred_at >= :cutoff
""")

_UPSERT_SCORE_SQL = text("""
    INSERT INTO community_scores
        (community_id, score, grade, window_days,
         incident_count, violent_count, property_count, qol_count, computed_at)
    VALUES
        (:community_id, :score, :grade, :window_days,
         :incident_count, :violent_count, :property_count, :qol_count, :computed_at)
""")


def compute_and_store(
    db_url: str,
    window_days: int = 365,
) -> list[CommunityResult]:
    engine = create_engine(db_url)
    now = datetime.now(tz=timezone.utc)
    cutoff = now - timedelta(days=window_days)

    params = {"half_life": HALF_LIFE_DAYS, "now": now, "cutoff": cutoff}

    with engine.begin() as conn:
        # Citywide baseline: per-1000-resident rate for all of Tallahassee
        row = conn.execute(_CITYWIDE_BASELINE_SQL, params).one()
        citywide_raw = float(row.citywide_raw)
        citywide_baseline = per_capita_rate(citywide_raw, CITY_POPULATION)
        logger.info(
            "Citywide: raw=%.2f baseline_per1k=%.4f", citywide_raw, citywide_baseline
        )

        # Per-community scores
        rows = conn.execute(_COMMUNITY_SCORES_SQL, params).fetchall()
        results: list[CommunityResult] = []

        for r in rows:
            pc = per_capita_rate(float(r.raw_score), r.population_est or 0)
            s = score_from_per_capita(pc, citywide_baseline)
            g = grade_from_score(s)
            results.append(CommunityResult(
                community_id=r.community_id,
                raw_score=float(r.raw_score),
                per_capita=pc,
                score=round(s, 2),
                grade=g,
                incident_count=int(r.incident_count or 0),
                violent_count=int(r.violent_count or 0),
                property_count=int(r.property_count or 0),
                qol_count=int(r.qol_count or 0),
            ))

        # Replace scores for this window (delete old, insert fresh)
        conn.execute(
            text("DELETE FROM community_scores WHERE window_days = :w"),
            {"w": window_days},
        )
        computed_at = now
        conn.execute(
            _UPSERT_SCORE_SQL,
            [
                {
                    "community_id": res.community_id,
                    "score": res.score,
                    "grade": res.grade,
                    "window_days": window_days,
                    "incident_count": res.incident_count,
                    "violent_count": res.violent_count,
                    "property_count": res.property_count,
                    "qol_count": res.qol_count,
                    "computed_at": computed_at,
                }
                for res in results
            ],
        )

    logger.info("Scored %d communities (window=%d days)", len(results), window_days)
    return results


# ---------------------------------------------------------------------------
# CLI entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import argparse, sys

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        stream=sys.stderr,
    )

    parser = argparse.ArgumentParser(description="Compute community safety scores")
    parser.add_argument("--window-days", type=int, default=365)
    parser.add_argument(
        "--db-url",
        default=os.getenv("DATABASE_URL", "postgresql://safenest:safenest@localhost:5432/safenest"),
    )
    args = parser.parse_args()

    results = compute_and_store(args.db_url, args.window_days)

    print(f"{'Community':40} {'Score':>6} {'Grade':>5} {'Incidents':>10} {'Violent':>8}")
    print("-" * 75)
    for r in sorted(results, key=lambda x: x.score, reverse=True):
        print(f"{r.community_id:<5} {r.score:>6.1f} {r.grade:>5} {r.incident_count:>10} {r.violent_count:>8}")
