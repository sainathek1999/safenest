from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text

from api.db import get_db
from api.models import MapCommunity, DISCLAIMER

from api.models import MapCommunity, DISCLAIMER

router = APIRouter(prefix="/map", tags=["map"])


@router.get("/communities", response_model=list[MapCommunity])
def map_communities(db: Session = Depends(get_db)):
    rows = db.execute(
        text("""
            SELECT
                c.id, c.name, c.kind,
                ST_Y(c.center::geometry) AS lat,
                ST_X(c.center::geometry) AS lon,
                cs.score, cs.grade, cs.incident_count, cs.violent_count
            FROM communities c
            LEFT JOIN LATERAL (
                SELECT score, grade, incident_count, violent_count
                FROM community_scores
                WHERE community_id = c.id
                ORDER BY computed_at DESC
                LIMIT 1
            ) cs ON true
            ORDER BY c.name
        """)
    ).fetchall()

    return [
        MapCommunity(
            id=r.id,
            name=r.name,
            kind=r.kind,
            lat=r.lat,
            lon=r.lon,
            score=r.score,
            grade=r.grade,
            incident_count=r.incident_count,
            violent_count=r.violent_count,
            disclaimer=DISCLAIMER,
        )
        for r in rows
    ]
