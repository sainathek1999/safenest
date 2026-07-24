"""
Fetch Tallahassee TOPS calls-for-service from the real enterprise MapServer
and upsert into the incidents table.

Source: City of Tallahassee TOPS - Crime Incidents 365 Days
URL:    https://cotinter.leoncountyfl.gov/cotinter/rest/services/Vector/COT_InterTOPS_D_WM/MapServer/2

Fields used:
  OBJECTID           — stable row ID within rolling 365-day window
  INCIDENT_TIME_ADJ  — epoch milliseconds (numeric field)
  LEGEND2            — crime type code (integer)
  DISPO_TEXT         — human-readable call type
  LOCATION_TEXT      — block-level location (often null)
  BEAT               — police beat

Usage:
    python -m ingest.fetch_incidents               # last 90 days
    python -m ingest.fetch_incidents --days 365    # full year
"""

import argparse
import hashlib
import json
import logging
import os
import sys
from datetime import datetime, timedelta, timezone
from typing import Generator

import httpx
from dotenv import load_dotenv
from sqlalchemy import create_engine, text

load_dotenv()

logger = logging.getLogger(__name__)

LAYER_URL = os.getenv(
    "ARCGIS_LAYER_URL",
    "https://cotinter.leoncountyfl.gov/cotinter/rest/services/Vector/COT_InterTOPS_D_WM/MapServer/2",
)
PAGE_SIZE = 1000  # TOPS MapServer caps at 1000 records per request

# LEGEND2 integer → severity_class
# Derived by inspecting all 70 distinct LEGEND2/DISPO_TEXT pairs from the layer.
LEGEND2_SEVERITY: dict[int, str] = {
    101: "property",   # ARSON
    102: "violent",    # ASSAULT
    103: "violent",    # AGG ASSAULT
    104: "property",   # AUTO THEFT
    105: "violent",    # BATTERY
    106: "violent",    # ASSAULT ON LEO
    107: "violent",    # BATTERY ON LEO
    108: "violent",    # AGG BATTERY
    109: "qol",        # BEV/ALC VIOLATION
    110: "violent",    # BOMB
    111: "violent",    # BOMB THREAT
    112: "exclude",    # AUTO THEFT RECOVERY (property recovered, not new crime)
    113: "property",   # BURGLARY - AUTO
    114: "property",   # BURGLARY - COMMERCIAL
    115: "property",   # BURGLARY - RESIDENTIAL
    116: "violent",    # CHILD ABUSE
    117: "qol",        # CITY ORD VIOLATION
    118: "property",   # CRIMINAL MISCHIEF
    119: "property",   # DEALING STOLEN PROP
    120: "qol",        # DISORDERLY CONDUCT
    121: "exclude",    # null / unknown
    122: "qol",        # DISORDERLY INTOXICATION
    123: "qol",        # DRUG VIOLATION
    124: "violent",    # ELDER ABUSE
    125: "violent",    # EXTORTION
    126: "property",   # FORGERY
    127: "property",   # FRAUD
    128: "qol",        # GAMBLING
    129: "qol",        # OBSCENE PHONE CALLS
    130: "violent",    # HOMICIDE
    131: "violent",    # KIDNAPPING
    132: "qol",        # LOITERING / PROWLING
    133: "qol",        # LOUD NOISE / MUSIC
    134: "qol",        # PROSTITUTION
    135: "exclude",    # RECOVERED PROP
    136: "qol",        # RESISTING LEO
    137: "violent",    # ROBBERY - ARMED
    138: "violent",    # ROBBERY - SNATCHING
    139: "violent",    # ROBBERY - STRONGARM
    140: "violent",    # SEXUAL BATTERY
    141: "violent",    # LEWD & LASCIVIOUS
    142: "qol",        # INDECENT EXPOSURE
    143: "violent",    # SUICIDE
    144: "violent",    # STALKING
    145: "property",   # THEFT - GRAND
    146: "property",   # THEFT - PETIT
    147: "qol",        # TRESPASSING
    148: "qol",        # TRESPASS WARNING
    149: "exclude",    # WANTED PERSON (lookout, not incident)
    150: "violent",    # WEAPONS VIOLATION
    151: "violent",    # ROBBERY - CARJACKING
    152: "qol",        # SUSPICIOUS
    153: "qol",        # SUSPICIOUS PACKAGE
    154: "exclude",    # HAZMAT
    155: "exclude",    # UNABLE TO VERIFY
    156: "exclude",    # HOAX
    157: "exclude",    # 911 HANGUP
    158: "qol",        # ANIMAL ABUSE
    159: "exclude",    # MISC SERVICE CALL
    160: "qol",        # UNDERAGE ALC POSS
    205: "exclude",    # ADMIN
    301: "exclude",    # CRASH W/O INJURIES (traffic)
    302: "exclude",    # CRASH WITH INJURIES (traffic)
    303: "property",   # CRASH - HIT & RUN
    306: "qol",        # DUI: .02
    307: "qol",        # DUI
    323: "exclude",    # TRAFFIC
    503: "exclude",    # COMMUNITY POLICING
    504: "exclude",    # COMMUNITY POLICING
    505: "exclude",    # COMMUNITY POLICING
}

FIELDS = ["OBJECTID", "INCIDENT_TIME_ADJ", "LEGEND2", "DISPO_TEXT", "LOCATION_TEXT", "BEAT"]


def _epoch_ms_to_dt(ms: int) -> datetime:
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc)


def fetch_pages(
    start_dt: datetime, end_dt: datetime, client: httpx.Client
) -> Generator[list[dict], None, None]:
    """Yield pages of raw feature dicts, filtering by INCIDENT_TIME_ADJ range."""
    start_str = start_dt.strftime("%Y-%m-%d %H:%M:%S")
    end_str = end_dt.strftime("%Y-%m-%d %H:%M:%S")
    where = f"INCIDENT_TIME_ADJ >= timestamp '{start_str}' AND INCIDENT_TIME_ADJ <= timestamp '{end_str}'"

    offset = 0
    while True:
        params = {
            "where": where,
            "outFields": ",".join(FIELDS),
            "outSR": "4326",
            "returnGeometry": "true",
            "resultOffset": offset,
            "resultRecordCount": PAGE_SIZE,
            "f": "json",
        }
        resp = client.get(f"{LAYER_URL}/query", params=params, timeout=60)
        resp.raise_for_status()
        data = resp.json()

        if "error" in data:
            raise RuntimeError(f"ArcGIS error: {data['error']}")

        features = data.get("features", [])
        if not features:
            break

        logger.info("offset=%d fetched=%d", offset, len(features))
        yield features

        if len(features) < PAGE_SIZE:
            break
        offset += PAGE_SIZE


def _build_record(feature: dict) -> dict | None:
    attrs = feature.get("attributes", {})
    geom = feature.get("geometry")

    objectid = attrs.get("OBJECTID")
    if objectid is None:
        return None

    incident_ms = attrs.get("INCIDENT_TIME_ADJ")
    if not incident_ms:
        return None
    occurred_at = _epoch_ms_to_dt(int(incident_ms))

    # LEGEND2 is esriFieldTypeString — cast to int for severity lookup
    legend2_raw = attrs.get("LEGEND2")
    dispo = attrs.get("DISPO_TEXT") or ""
    try:
        legend2_int = int(legend2_raw) if legend2_raw is not None else -1
    except (ValueError, TypeError):
        legend2_int = -1
    severity = LEGEND2_SEVERITY.get(legend2_int, "exclude")

    # outSR=4326 means geometry.x = longitude, geometry.y = latitude
    wkt_geom = None
    if geom and geom.get("x") is not None and geom.get("y") is not None:
        lon, lat = geom["x"], geom["y"]
        # Sanity check: Tallahassee bbox
        if 30.2 <= lat <= 30.7 and -84.7 <= lon <= -84.1:
            wkt_geom = f"SRID=4326;POINT({lon} {lat})"

    return {
        "external_id": str(objectid),
        "type": str(legend2_raw) if legend2_raw is not None else "",
        "type_trans": dispo,
        "type_group": dispo,
        "severity_class": severity,
        "geom": wkt_geom,
        "occurred_at": occurred_at,
        "agency": "TPD",
        "neighborhood": None,
        "obfuscated_address": attrs.get("LOCATION_TEXT"),
        "zone": attrs.get("BEAT"),
        "priority": None,
        "raw": attrs,
    }


UPSERT_SQL = text("""
    INSERT INTO incidents (
        external_id, type, type_trans, type_group, severity_class,
        geom, occurred_at, agency, neighborhood,
        obfuscated_address, zone, priority, raw
    ) VALUES (
        :external_id, :type, :type_trans, :type_group,
        CAST(:severity_class AS severity_class),
        ST_GeomFromEWKT(:geom), :occurred_at, :agency, :neighborhood,
        :obfuscated_address, :zone, :priority, CAST(:raw AS jsonb)
    )
    ON CONFLICT (external_id) DO UPDATE SET
        type           = EXCLUDED.type,
        type_trans     = EXCLUDED.type_trans,
        type_group     = EXCLUDED.type_group,
        severity_class = EXCLUDED.severity_class,
        geom           = EXCLUDED.geom,
        occurred_at    = EXCLUDED.occurred_at,
        obfuscated_address = EXCLUDED.obfuscated_address,
        zone           = EXCLUDED.zone,
        raw            = EXCLUDED.raw
""")

UPSERT_SQL_NULL_GEOM = text("""
    INSERT INTO incidents (
        external_id, type, type_trans, type_group, severity_class,
        geom, occurred_at, agency, neighborhood,
        obfuscated_address, zone, priority, raw
    ) VALUES (
        :external_id, :type, :type_trans, :type_group,
        CAST(:severity_class AS severity_class),
        NULL, :occurred_at, :agency, :neighborhood,
        :obfuscated_address, :zone, :priority, CAST(:raw AS jsonb)
    )
    ON CONFLICT (external_id) DO UPDATE SET
        type           = EXCLUDED.type,
        type_trans     = EXCLUDED.type_trans,
        type_group     = EXCLUDED.type_group,
        severity_class = EXCLUDED.severity_class,
        occurred_at    = EXCLUDED.occurred_at,
        obfuscated_address = EXCLUDED.obfuscated_address,
        zone           = EXCLUDED.zone,
        raw            = EXCLUDED.raw
""")


def main(start_dt: datetime, end_dt: datetime, db_url: str) -> None:
    engine = create_engine(db_url)
    inserted = skipped = no_geom = 0

    with httpx.Client() as client, engine.begin() as conn:
        for page in fetch_pages(start_dt, end_dt, client):
            for feature in page:
                rec = _build_record(feature)
                if rec is None:
                    skipped += 1
                    continue

                params = {**rec, "raw": json.dumps(rec["raw"])}
                if rec["geom"] is not None:
                    conn.execute(UPSERT_SQL, params)
                else:
                    no_geom += 1
                    conn.execute(UPSERT_SQL_NULL_GEOM, params)
                inserted += 1

    logger.info("done: upserted=%d no_geom=%d skipped=%d", inserted, no_geom, skipped)
    print(f"Upserted {inserted} incidents ({no_geom} without geom), skipped {skipped}.")


if __name__ == "__main__":
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        stream=sys.stderr,
    )

    parser = argparse.ArgumentParser(description="Fetch Tallahassee TOPS calls-for-service")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--days", type=int, default=365, help="Fetch last N days (default 365)")
    group.add_argument("--start", type=str, metavar="YYYY-MM-DD")
    parser.add_argument("--end", type=str, metavar="YYYY-MM-DD")
    parser.add_argument(
        "--db-url",
        default=os.getenv("DATABASE_URL", "postgresql://safenest:safenest@localhost:5432/safenest"),
    )
    args = parser.parse_args()

    now = datetime.now(tz=timezone.utc)
    start_dt = (
        datetime.fromisoformat(args.start).replace(tzinfo=timezone.utc)
        if args.start
        else now - timedelta(days=args.days)
    )
    end_dt = (
        datetime.fromisoformat(args.end).replace(tzinfo=timezone.utc)
        if args.end
        else now
    )

    main(start_dt, end_dt, args.db_url)
