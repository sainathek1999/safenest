# SafeNest

Community safety search for Tallahassee, FL. Know before you sign.

Search any apartment complex or neighborhood and get a safety score built from real police and sheriff dispatch data — not self-reported crime stats, not Nextdoor, but what the Consolidated Dispatch Agency actually responded to.

**Live example:** Killearn Estates scores 98/A. College Town scores in the 20s/F. Same city, wildly different reality. SafeNest shows you why before you commit to a 12-month lease.

---

## What it does

- **Safety score (0–100 + A–F grade)** — incident count within each community's boundary, weighted by severity (violent 5×, property 2×, quality-of-life 1×), recency-decayed (90-day half-life), normalized per 1,000 residents against the citywide baseline
- **Report page per community** — score gauge, incident breakdown, 12-month trend, rank among all 69 communities, recent incidents table, resident reviews
- **Map view** — color-coded markers by grade across all of Tallahassee, filter by grade and type, search by address to find nearby communities
- **Compare** — select two communities on the map for side-by-side detail

## Data source

City of Tallahassee / Leon County Consolidated Dispatch Agency (CDA) TOPS system via the ArcGIS REST API at `cotinter.leoncountyfl.gov`. This is **calls for service** — what was dispatched — not confirmed crimes or official crime statistics. Every score display includes this disclaimer.

~69 communities seeded: FSU-area apartments, midtown neighborhoods, Killearn, Southwood, Ox Bottom, and more.

---

## Stack

| Layer | Tech |
|-------|------|
| Database | PostgreSQL 16 + PostGIS 3.4 |
| Backend | Python 3.11, FastAPI, SQLAlchemy, Alembic |
| Ingest | ArcGIS REST API (paginated, idempotent upsert) |
| Frontend | React + Vite, React Router, Leaflet, Recharts |
| Deploy | Docker Compose (local), Dockerfile for each service |

---

## Running locally

**Prerequisites:** Docker Desktop, Python 3.11+, Node 20+

```bash
# 1. Start Postgres + PostGIS
docker compose up -d db

# 2. Python environment
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 3. Environment
cp .env.example .env

# 4. Run migrations
alembic upgrade head

# 5. Seed communities (~69 Tallahassee communities)
python -m ingest.seed_communities

# 6. Ingest incident data (last 365 days from TOPS)
python -m ingest.fetch_incidents

# 7. Compute safety scores
python -m scoring.compute --window-days 365

# 8. Start API
uvicorn api.main:app --reload --port 8000

# 9. Start frontend (separate terminal)
cd frontend && npm install && npm run dev
```

App at `http://localhost:5173` · API at `http://localhost:8000` · Docs at `http://localhost:8000/docs`

---

## Project structure

```
.
├── api/                  FastAPI app
│   ├── routers/          communities, map, reviews endpoints
│   └── models.py         Pydantic response models
├── ingest/
│   ├── fetch_incidents.py  ArcGIS TOPS ingest (paginated, upsert)
│   └── seed_communities.py OSM + Nominatim community seeding
├── scoring/
│   └── compute.py        Severity weights + decay + normalization
├── migrations/           Alembic migrations
├── tests/                Scoring unit tests (30 cases)
├── frontend/             React app
│   └── src/
│       ├── pages/        HomePage, ReportPage, MapPage
│       └── components/   Map, charts, search, reviews
├── Dockerfile.api
├── frontend/Dockerfile.frontend
└── docker-compose.yml    db + api + frontend
```

---

## Scoring model

```
weighted_score = Σ severity_weight × exp(-ln(2)/90 × days_ago)
per_capita     = weighted_score / (population / 1000)
safety_score   = clamp(100 × (1 - per_capita / (2 × citywide_baseline)), 0, 100)
```

Severity weights: violent = 5, property = 2, quality-of-life = 1, traffic/other = excluded.  
Grades: A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60, F < 60.

---

## Ethics note

Scores use per-capita rates, not raw counts. Neutral presentation throughout — no steering language. Calls-for-service disclaimer on every score. Built with Fair Housing Act awareness: the data is presented to inform, not to label communities.
