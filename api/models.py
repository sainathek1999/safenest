from datetime import datetime
from typing import Optional
from pydantic import BaseModel


DISCLAIMER = (
    "Data reflects calls for service from the Consolidated Dispatch Agency CAD system "
    "(TPD + Leon County Sheriff). These are calls for service, NOT official crime statistics "
    "or confirmed criminal activity. Do not use for housing decisions without consulting "
    "additional sources."
)


class CommunitySearchResult(BaseModel):
    id: int
    name: str
    kind: str
    score: Optional[float]
    grade: Optional[str]
    incident_count: Optional[int]


class IncidentBreakdown(BaseModel):
    violent: int
    property: int
    qol: int
    total: int


class MonthlyCount(BaseModel):
    month: str  # "2025-07"
    count: int


class CommunityProfile(BaseModel):
    id: int
    name: str
    kind: str
    score: Optional[float]
    grade: Optional[str]
    rank: Optional[int]
    total_communities: Optional[int]
    window_days: Optional[int]
    computed_at: Optional[datetime]
    breakdown: IncidentBreakdown
    trend: list[MonthlyCount]
    lat: float
    lon: float
    radius_m: int
    population_est: Optional[int]
    disclaimer: str = DISCLAIMER


class IncidentRecord(BaseModel):
    id: int
    type_trans: Optional[str]
    severity_class: Optional[str]
    occurred_at: datetime
    obfuscated_address: Optional[str]
    zone: Optional[str]


class MapCommunity(BaseModel):
    id: int
    name: str
    kind: str
    lat: float
    lon: float
    score: Optional[float]
    grade: Optional[str]
    incident_count: Optional[int]
    violent_count: Optional[int]
    disclaimer: str = DISCLAIMER


class NearbyResult(BaseModel):
    id: int
    name: str
    kind: str
    lat: float
    lon: float
    score: Optional[float]
    grade: Optional[str]
    incident_count: Optional[int]
    distance_m: float
