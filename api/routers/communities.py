from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import text

from api.db import get_db
from api.models import (
    CommunitySearchResult,
    CommunityProfile,
    IncidentBreakdown,
    IncidentRecord,
    MonthlyCount,
    NearbyResult,
    DISCLAIMER,
)

router = APIRouter(prefix="/communities", tags=["communities"])


@router.get("", response_model=list[CommunitySearchResult])
def search_communities(
    q: str = Query("", max_length=100),
    limit: int = Query(10, le=50),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        text("""
            SELECT
                c.id, c.name, c.kind,
                cs.score, cs.grade, cs.incident_count
            FROM communities c
            LEFT JOIN LATERAL (
                SELECT score, grade, incident_count
                FROM community_scores
                WHERE community_id = c.id
                ORDER BY computed_at DESC
                LIMIT 1
            ) cs ON true
            WHERE c.name ILIKE :prefix
            ORDER BY c.name
            LIMIT :limit
        """),
        {"prefix": f"{q}%", "limit": limit},
    ).fetchall()

    return [
        CommunitySearchResult(
            id=r.id,
            name=r.name,
            kind=r.kind,
            score=r.score,
            grade=r.grade,
            incident_count=r.incident_count,
        )
        for r in rows
    ]


@router.get("/near", response_model=list[NearbyResult])
def near_communities(
    lat: float = Query(..., ge=30.2, le=30.7),
    lon: float = Query(..., ge=-84.7, le=-84.1),
    radius_m: int = Query(3000, ge=500, le=10000),
    limit: int = Query(10, le=30),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        text("""
            SELECT
                c.id, c.name, c.kind,
                ST_Y(c.center::geometry) AS lat,
                ST_X(c.center::geometry) AS lon,
                ST_Distance(c.center::geography, ST_MakePoint(:lon, :lat)::geography) AS distance_m,
                cs.score, cs.grade, cs.incident_count
            FROM communities c
            LEFT JOIN LATERAL (
                SELECT score, grade, incident_count
                FROM community_scores
                WHERE community_id = c.id
                ORDER BY computed_at DESC
                LIMIT 1
            ) cs ON true
            WHERE ST_DWithin(
                c.center::geography,
                ST_MakePoint(:lon, :lat)::geography,
                :radius_m
            )
            ORDER BY distance_m
            LIMIT :limit
        """),
        {"lat": lat, "lon": lon, "radius_m": radius_m, "limit": limit},
    ).fetchall()

    return [
        NearbyResult(
            id=r.id,
            name=r.name,
            kind=r.kind,
            lat=r.lat,
            lon=r.lon,
            score=r.score,
            grade=r.grade,
            incident_count=r.incident_count,
            distance_m=round(r.distance_m),
        )
        for r in rows
    ]


@router.get("/{community_id}", response_model=CommunityProfile)
def get_community(community_id: int, db: Session = Depends(get_db)):
    community = db.execute(
        text("""
            WITH latest_scores AS (
                SELECT DISTINCT ON (community_id)
                    community_id, score, grade, window_days, computed_at,
                    violent_count, property_count, qol_count, incident_count,
                    RANK() OVER (ORDER BY score DESC NULLS LAST) AS rank,
                    COUNT(*) OVER () AS total_communities
                FROM community_scores
                ORDER BY community_id, computed_at DESC
            )
            SELECT
                c.id, c.name, c.kind, c.radius_m, c.population_est,
                ST_Y(c.center::geometry) AS lat,
                ST_X(c.center::geometry) AS lon,
                ls.score, ls.grade, ls.window_days, ls.computed_at,
                ls.violent_count, ls.property_count, ls.qol_count, ls.incident_count,
                ls.rank, ls.total_communities
            FROM communities c
            LEFT JOIN latest_scores ls ON ls.community_id = c.id
            WHERE c.id = :id
        """),
        {"id": community_id},
    ).fetchone()

    if not community:
        raise HTTPException(status_code=404, detail="Community not found")

    # 12-month monthly trend
    cutoff = datetime.now(tz=timezone.utc) - timedelta(days=365)
    trend_rows = db.execute(
        text("""
            SELECT
                TO_CHAR(occurred_at AT TIME ZONE 'America/New_York', 'YYYY-MM') AS month,
                COUNT(*) AS cnt
            FROM incidents i
            WHERE i.severity_class != 'exclude'
              AND i.occurred_at >= :cutoff
              AND (
                EXISTS (
                    SELECT 1 FROM communities c
                    WHERE c.id = :cid
                      AND c.geom IS NOT NULL
                      AND ST_Within(i.geom, c.geom)
                )
                OR EXISTS (
                    SELECT 1 FROM communities c
                    WHERE c.id = :cid
                      AND c.geom IS NULL
                      AND i.geom IS NOT NULL
                      AND ST_DWithin(i.geom::geography, c.center::geography, c.radius_m)
                )
              )
            GROUP BY month
            ORDER BY month
        """),
        {"cid": community_id, "cutoff": cutoff},
    ).fetchall()

    trend = [MonthlyCount(month=r.month, count=int(r.cnt)) for r in trend_rows]

    return CommunityProfile(
        id=community.id,
        name=community.name,
        kind=community.kind,
        score=community.score,
        grade=community.grade,
        rank=community.rank,
        total_communities=community.total_communities,
        window_days=community.window_days,
        computed_at=community.computed_at,
        breakdown=IncidentBreakdown(
            violent=community.violent_count or 0,
            property=community.property_count or 0,
            qol=community.qol_count or 0,
            total=community.incident_count or 0,
        ),
        trend=trend,
        lat=community.lat,
        lon=community.lon,
        radius_m=community.radius_m,
        population_est=community.population_est,
        disclaimer=DISCLAIMER,
    )


@router.get("/{community_id}/incidents", response_model=list[IncidentRecord])
def get_community_incidents(
    community_id: int,
    days: int = Query(90, le=365),
    db: Session = Depends(get_db),
):
    community = db.execute(
        text("SELECT id FROM communities WHERE id = :id"),
        {"id": community_id},
    ).fetchone()
    if not community:
        raise HTTPException(status_code=404, detail="Community not found")

    cutoff = datetime.now(tz=timezone.utc) - timedelta(days=days)
    rows = db.execute(
        text("""
            SELECT
                i.id, i.type_trans, i.severity_class::text,
                i.occurred_at, i.obfuscated_address, i.zone
            FROM incidents i
            WHERE i.severity_class != 'exclude'
              AND i.occurred_at >= :cutoff
              AND i.geom IS NOT NULL
              AND (
                EXISTS (
                    SELECT 1 FROM communities c
                    WHERE c.id = :cid
                      AND c.geom IS NOT NULL
                      AND ST_Within(i.geom, c.geom)
                )
                OR EXISTS (
                    SELECT 1 FROM communities c
                    WHERE c.id = :cid
                      AND c.geom IS NULL
                      AND ST_DWithin(i.geom::geography, c.center::geography, c.radius_m)
                )
              )
            ORDER BY i.occurred_at DESC
            LIMIT 500
        """),
        {"cid": community_id, "cutoff": cutoff},
    ).fetchall()

    return [
        IncidentRecord(
            id=r.id,
            type_trans=r.type_trans,
            severity_class=r.severity_class,
            occurred_at=r.occurred_at,
            obfuscated_address=r.obfuscated_address,
            zone=r.zone,
        )
        for r in rows
    ]
