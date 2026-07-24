# SafeNest — Community Safety Search for Tallahassee

Yelp-style app for searching Tallahassee communities/apartment complexes with crime-awareness scores built from public calls-for-service data, plus resident reviews.

## Context / Decisions Made

- **Crime data source:** City of Tallahassee TOPS data via the city's ArcGIS REST API (opendata-talgov.opendata.arcgis.com / talgov.com/gis). Data is CAD calls-for-service from TPD + Leon County Sheriff — NOT official crime stats. App must display this disclaimer.
- **Stack:** Python 3.11+, FastAPI, PostgreSQL + PostGIS, React + Leaflet (or Mapbox GL), recharts for charts.
- **Scoring model:** per-community incident count within polygon/radius, severity-weighted (violent 5x, property 2x, quality-of-life 1x), recency decay (90-day half-life), normalized per 1,000 residents against citywide baseline → 0–100 score + letter grade.
- **Ethics/legal:** neutral presentation (no steering language, Fair Housing Act awareness), per-capita rates not raw counts, calls-for-service disclaimer on every score.

## Phase Plan

### Phase 1 — Data foundation
1. Explore the Tallahassee ArcGIS open data portal; identify the incidents/calls-for-service feature layer and its REST query endpoint. Verify fields: incident type, lat/lng, timestamp, agency.
2. Write `ingest/fetch_incidents.py`: query the ArcGIS REST API (JSON, paginated, date-range filter), idempotent upsert.
3. PostGIS schema:
   - `incidents(id PK, external_id UNIQUE, type, severity_class, geom GEOMETRY(Point, 4326), occurred_at, agency, raw JSONB)`
   - `communities(id PK, name, kind ENUM('apartment','neighborhood'), geom GEOMETRY(Polygon,4326) NULL, center GEOMETRY(Point,4326), radius_m INT, population_est INT)`
   - `community_scores(community_id FK, score NUMERIC, grade TEXT, window_days INT, computed_at)`
   - Spatial indexes (GIST) on geom columns.
4. Severity mapping table: map CAD call types → violent / property / qol / exclude (traffic etc.).
5. Nightly cron (or manual CLI command) to refresh incidents.

### Phase 2 — Seeding communities
1. Seed ~50 apartment complexes + named neighborhoods near FSU / midtown / Killearn. Sources: OpenStreetMap Overpass API (free) or Google Places API. Store center + radius (default 600 m) if no polygon.
2. Population estimates: rough per-complex unit counts or census block group data (ACS API) for neighborhoods.

### Phase 3 — Scoring service
1. `scoring/compute.py`: for each community, ST_DWithin query on incidents, apply severity weights + exponential recency decay, normalize per 1,000 residents, scale against citywide baseline → 0–100 + grade.
2. Store results in `community_scores`; recompute nightly after ingest.

### Phase 4 — API (FastAPI)
- `GET /communities?q=` — typeahead search (name, prefix match)
- `GET /communities/{id}` — profile: score, grade, incident breakdown by category, 12-month trend series
- `GET /communities/{id}/incidents?days=90` — recent incidents (block-level)
- `GET /map/communities` — all communities with scores for map rendering
- Reviews (v2): `POST/GET /communities/{id}/reviews`, star aggregates
- CORS for local React dev; pydantic models throughout; pytest for scoring logic.

### Phase 5 — Frontend (React)
1. Map view: Leaflet map of Tallahassee, color-coded community markers by grade, click → detail panel.
2. Search bar with typeahead hitting `/communities?q=`.
3. Community detail page: score card, incident category breakdown (recharts bar), 12-month trend (line), disclaimer banner, reviews section (v2).
4. Mobile-responsive; keep WCAG/508 in mind (Sai has accessibility experience — use it as a selling point).

### Phase 6 — Polish / v2
- User accounts + reviews
- Score-over-time sparklines
- Compare two communities side by side
- Deploy: Docker Compose (api + db + frontend), then Fly.io/Render + Neon Postgres

## Working Agreements for Claude Code

- Terse, action-oriented output; no filler.
- Don't fabricate data source fields — inspect the actual ArcGIS layer schema first and adapt the mapping.
- All migrations via Alembic; never raw schema edits.
- Write tests for the scoring function (severity weights, decay, normalization edge cases).
- Every score display component must include the calls-for-service disclaimer.

## First Command Suggestions

```
# In an empty repo:
claude "Read CLAUDE.md. Start Phase 1: find the Tallahassee ArcGIS incidents feature layer, inspect its schema, and write ingest/fetch_incidents.py plus the Alembic migration for the PostGIS schema described. Use docker-compose for Postgres+PostGIS locally."
```
