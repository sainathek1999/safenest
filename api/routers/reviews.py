from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session
from sqlalchemy import text

from api.db import get_db

router = APIRouter(prefix="/communities", tags=["reviews"])


class ReviewCreate(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    body: Optional[str] = Field(None, max_length=2000)
    author_name: Optional[str] = Field(None, max_length=80)

    @field_validator("body", "author_name", mode="before")
    @classmethod
    def strip_and_none(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v if v else None
        return v


class ReviewResponse(BaseModel):
    id: int
    rating: int
    body: Optional[str]
    author_name: Optional[str]
    created_at: datetime


@router.post("/{community_id}/reviews", response_model=ReviewResponse, status_code=201)
def create_review(community_id: int, payload: ReviewCreate, db: Session = Depends(get_db)):
    exists = db.execute(
        text("SELECT 1 FROM communities WHERE id = :id"), {"id": community_id}
    ).fetchone()
    if not exists:
        raise HTTPException(status_code=404, detail="Community not found")

    row = db.execute(
        text("""
            INSERT INTO reviews (community_id, rating, body, author_name)
            VALUES (:cid, :rating, :body, :author_name)
            RETURNING id, rating, body, author_name, created_at
        """),
        {
            "cid": community_id,
            "rating": payload.rating,
            "body": payload.body,
            "author_name": payload.author_name,
        },
    ).fetchone()
    db.commit()
    return ReviewResponse(
        id=row.id,
        rating=row.rating,
        body=row.body,
        author_name=row.author_name,
        created_at=row.created_at,
    )


@router.get("/{community_id}/reviews", response_model=list[ReviewResponse])
def list_reviews(community_id: int, db: Session = Depends(get_db)):
    rows = db.execute(
        text("""
            SELECT id, rating, body, author_name, created_at
            FROM reviews
            WHERE community_id = :cid
            ORDER BY created_at DESC
            LIMIT 100
        """),
        {"cid": community_id},
    ).fetchall()
    return [
        ReviewResponse(
            id=r.id,
            rating=r.rating,
            body=r.body,
            author_name=r.author_name,
            created_at=r.created_at,
        )
        for r in rows
    ]
