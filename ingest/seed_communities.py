"""
Seed the communities table with Tallahassee apartment complexes and neighborhoods.

Sources:
  1. OpenStreetMap Overpass API — buildings tagged apartments/residential + named
  2. OpenStreetMap Overpass API — place=neighbourhood nodes
  3. Curated list of well-known complexes not well-represented in OSM
  4. Nominatim geocoding for curated entries without coordinates

Usage:
    python -m ingest.seed_communities
    python -m ingest.seed_communities --dry-run
"""

import argparse
import logging
import os
import sys
import time
from dataclasses import dataclass, field
from typing import Optional

import httpx
from dotenv import load_dotenv
from sqlalchemy import create_engine, text

load_dotenv()
logger = logging.getLogger(__name__)

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
TALLY_BBOX = "30.2,-84.7,30.7,-84.1"

# Default radius for apartment complexes (meters) and neighborhoods
APT_RADIUS_M = 300
HOOD_RADIUS_M = 800

# Default pop estimates — refined where OSM units tag is available
APT_POP_DEFAULT = 200
HOOD_POP_DEFAULT = 3000


@dataclass
class Community:
    name: str
    kind: str  # 'apartment' | 'neighborhood'
    lat: float
    lon: float
    radius_m: int
    population_est: int
    address: Optional[str] = None
    source: str = "osm"


# ---------------------------------------------------------------------------
# Well-known Tallahassee complexes not reliably in OSM
# (name, address, approx_units)
# ---------------------------------------------------------------------------
CURATED_APARTMENTS = [
    ("The Hub at Tallahassee", "600 W Gaines St, Tallahassee, FL", 700),
    ("The Standard at Tallahassee", "1 Standard Way, Tallahassee, FL", 575),
    ("Collegiate Village", "3270 Collegiate Dr, Tallahassee, FL", 400),
    ("Copper Beech Townhomes", "2700 Sharer Rd, Tallahassee, FL", 800),
    ("Magnolia Village Apartments", "2810 Sharer Rd, Tallahassee, FL", 250),
    ("Seminole Grand", "2020 W Pensacola St, Tallahassee, FL", 300),
    ("The Pointe at Tallahassee", "3330 W Tharpe St, Tallahassee, FL", 300),
    ("College Suites at Tallahassee", "116 W Pensacola St, Tallahassee, FL", 600),
    ("Lofts on Gaines", "444 W Gaines St, Tallahassee, FL", 350),
    ("The Retreat at Tallahassee", "3100 Retreat Dr, Tallahassee, FL", 500),
    ("Cascades Park Apartments", "1305 N Meridian Rd, Tallahassee, FL", 300),
    ("Governors Square Apartments", "3355 Sharer Rd, Tallahassee, FL", 400),
    ("Canopy Apartments", "1940 Pullen Rd, Tallahassee, FL", 300),
    ("Savannah Station", "1015 Thomasville Rd, Tallahassee, FL", 250),
    ("Killearn Lakes Apartments", "3591 Doris Dr, Tallahassee, FL", 200),
    ("Legacy at Tallahassee", "2400 Riggins Rd, Tallahassee, FL", 250),
    ("Park Avenue Apartments", "1200 S Gadsden St, Tallahassee, FL", 150),
    ("The Edison", "106 E Georgia St, Tallahassee, FL", 250),
    ("SkyHouse Tallahassee", "200 N Duval St, Tallahassee, FL", 320),
    ("Midtown at College Town", "714 W Madison St, Tallahassee, FL", 200),
]

CURATED_NEIGHBORHOODS = [
    ("Killearn Estates", "Killearn Estates, Tallahassee, FL", 8000),
    ("Killearn Lakes", "Killearn Lakes, Tallahassee, FL", 6000),
    ("Betton Hills", "Betton Hills, Tallahassee, FL", 4000),
    ("Midtown Tallahassee", "Midtown, Tallahassee, FL", 5000),
    ("College Town", "College Town, Tallahassee, FL", 3000),
    ("Frenchtown", "Frenchtown, Tallahassee, FL", 4000),
    ("Myers Park", "Myers Park, Tallahassee, FL", 3500),
    ("Southwood", "Southwood, Tallahassee, FL", 7000),
    ("Waverly Hills", "Waverly Hills, Tallahassee, FL", 3000),
    ("Forest Heights", "Forest Heights, Tallahassee, FL", 2500),
    ("Apalachee Ridge", "Apalachee Ridge, Tallahassee, FL", 3000),
    ("Ox Bottom", "Ox Bottom, Tallahassee, FL", 5000),
]


HEADERS = {"User-Agent": "SafeNest-Tallahassee/1.0 (sainathek1999@gmail.com)"}


def overpass_query(query: str, client: httpx.Client) -> dict:
    resp = client.post(OVERPASS_URL, data={"data": query}, headers=HEADERS, timeout=60)
    resp.raise_for_status()
    return resp.json()


def fetch_osm_apartments(client: httpx.Client) -> list[Community]:
    query = f"""
[out:json][timeout:30];
(
  way["building"="apartments"]["name"]({TALLY_BBOX});
  way["building"="residential"]["name"]({TALLY_BBOX});
  relation["building"="apartments"]["name"]({TALLY_BBOX});
  relation["building"="residential"]["name"]({TALLY_BBOX});
);
out center tags;
"""
    data = overpass_query(query, client)
    communities = []
    for el in data.get("elements", []):
        name = el.get("tags", {}).get("name", "").strip()
        if not name or len(name) < 3:
            continue
        center = el.get("center") or {}
        lat = center.get("lat") or el.get("lat")
        lon = center.get("lon") or el.get("lon")
        if not lat or not lon:
            continue
        tags = el.get("tags", {})
        addr = tags.get("addr:full") or (
            f"{tags.get('addr:housenumber', '')} {tags.get('addr:street', '')}".strip() or None
        )
        # OSM `units` tag → population estimate
        units_raw = tags.get("units") or tags.get("building:units")
        try:
            units = int(units_raw)
        except (TypeError, ValueError):
            units = None
        pop = (units * 2) if units else APT_POP_DEFAULT

        communities.append(Community(
            name=name,
            kind="apartment",
            lat=lat,
            lon=lon,
            radius_m=APT_RADIUS_M,
            population_est=pop,
            address=addr,
            source="osm",
        ))
    logger.info("OSM apartments: %d", len(communities))
    return communities


def fetch_osm_neighborhoods(client: httpx.Client) -> list[Community]:
    query = f"""
[out:json][timeout:30];
(
  node["place"="neighbourhood"]({TALLY_BBOX});
  node["place"="suburb"]({TALLY_BBOX});
  node["place"="quarter"]({TALLY_BBOX});
);
out body;
"""
    data = overpass_query(query, client)
    communities = []
    for el in data.get("elements", []):
        name = el.get("tags", {}).get("name", "").strip()
        if not name:
            continue
        lat = el.get("lat")
        lon = el.get("lon")
        if not lat or not lon:
            continue
        communities.append(Community(
            name=name,
            kind="neighborhood",
            lat=lat,
            lon=lon,
            radius_m=HOOD_RADIUS_M,
            population_est=HOOD_POP_DEFAULT,
            source="osm",
        ))
    logger.info("OSM neighborhoods: %d", len(communities))
    return communities


def nominatim_geocode(query: str, client: httpx.Client) -> Optional[tuple[float, float]]:
    """Returns (lat, lon) or None."""
    time.sleep(1.1)  # Nominatim rate limit: 1 req/sec
    params = {
        "q": query,
        "format": "json",
        "limit": 1,
        "countrycodes": "us",
        "viewbox": "-84.7,30.2,-84.1,30.7",
        "bounded": 1,
    }
    headers = {"User-Agent": "SafeNest-Tallahassee/1.0 (sainathek1999@gmail.com)"}
    resp = client.get(NOMINATIM_URL, params=params, headers=headers, timeout=15)
    resp.raise_for_status()
    results = resp.json()
    if not results:
        # retry without bounded box
        params.pop("bounded")
        params.pop("viewbox")
        time.sleep(1.1)
        resp = client.get(NOMINATIM_URL, params=params, headers=headers, timeout=15)
        results = resp.json()
    if results:
        return float(results[0]["lat"]), float(results[0]["lon"])
    return None


def geocode_curated(
    entries: list[tuple],
    kind: str,
    default_radius: int,
    client: httpx.Client,
) -> list[Community]:
    communities = []
    for row in entries:
        name, address = row[0], row[1]
        pop = row[2] if kind == "apartment" else row[2]
        if kind == "apartment":
            pop = pop * 2  # units → residents (2 per unit avg)

        coords = nominatim_geocode(address, client)
        if coords is None:
            logger.warning("No geocode: %s", name)
            continue
        lat, lon = coords
        communities.append(Community(
            name=name,
            kind=kind,
            lat=lat,
            lon=lon,
            radius_m=default_radius,
            population_est=pop,
            address=address,
            source="curated",
        ))
        logger.info("Geocoded: %s → %.4f, %.4f", name, lat, lon)
    return communities


INSERT_SQL = text("""
    INSERT INTO communities (name, kind, center, radius_m, population_est, address)
    VALUES (
        :name,
        CAST(:kind AS community_kind),
        ST_SetSRID(ST_MakePoint(:lon, :lat), 4326),
        :radius_m,
        :population_est,
        :address
    )
    ON CONFLICT (name) DO NOTHING
""")


def deduplicate(communities: list[Community]) -> list[Community]:
    """Keep first occurrence by normalized name."""
    seen: set[str] = set()
    out = []
    for c in communities:
        key = c.name.lower().strip()
        if key not in seen:
            seen.add(key)
            out.append(c)
    return out


def seed(db_url: str, dry_run: bool = False) -> None:
    with httpx.Client() as client:
        all_communities: list[Community] = []

        # OSM sources
        all_communities += fetch_osm_apartments(client)
        all_communities += fetch_osm_neighborhoods(client)

        # Curated apartments (geocode via Nominatim)
        logger.info("Geocoding %d curated apartments...", len(CURATED_APARTMENTS))
        all_communities += geocode_curated(CURATED_APARTMENTS, "apartment", APT_RADIUS_M, client)

        # Curated neighborhoods
        logger.info("Geocoding %d curated neighborhoods...", len(CURATED_NEIGHBORHOODS))
        all_communities += geocode_curated(CURATED_NEIGHBORHOODS, "neighborhood", HOOD_RADIUS_M, client)

    unique = deduplicate(all_communities)
    apts = sum(1 for c in unique if c.kind == "apartment")
    hoods = sum(1 for c in unique if c.kind == "neighborhood")
    logger.info("Total unique: %d (%d apts, %d neighborhoods)", len(unique), apts, hoods)

    if dry_run:
        for c in unique:
            print(f"[{c.kind}] {c.name} ({c.lat:.4f}, {c.lon:.4f}) pop={c.population_est} src={c.source}")
        return

    engine = create_engine(db_url)
    inserted = 0
    with engine.begin() as conn:
        for c in unique:
            conn.execute(INSERT_SQL, {
                "name": c.name,
                "kind": c.kind,
                "lat": c.lat,
                "lon": c.lon,
                "radius_m": c.radius_m,
                "population_est": c.population_est,
                "address": c.address,
            })
            inserted += 1

    print(f"Seeded {inserted} communities ({apts} apartments, {hoods} neighborhoods).")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", stream=sys.stderr)

    parser = argparse.ArgumentParser(description="Seed communities table")
    parser.add_argument("--dry-run", action="store_true", help="Print without inserting")
    parser.add_argument(
        "--db-url",
        default=os.getenv("DATABASE_URL", "postgresql://safenest:safenest@localhost:5432/safenest"),
    )
    args = parser.parse_args()
    seed(args.db_url, dry_run=args.dry_run)
