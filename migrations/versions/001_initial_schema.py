"""Initial PostGIS schema

Revision ID: 001
Revises:
Create Date: 2026-07-24
"""
from typing import Sequence, Union

import sqlalchemy as sa
import geoalchemy2
from alembic import op

revision: str = "001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    # Enums are created automatically by SQLAlchemy when create_table runs.

    op.create_table(
        "incidents",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True),
        sa.Column("external_id", sa.Text, nullable=False, unique=True),
        sa.Column("type", sa.Text, nullable=False),
        sa.Column("type_trans", sa.Text),
        sa.Column("type_group", sa.Text),
        sa.Column(
            "severity_class",
            sa.Enum("violent", "property", "qol", "exclude", name="severity_class"),
            nullable=True,
        ),
        sa.Column("geom", geoalchemy2.Geometry("POINT", srid=4326), nullable=True),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("agency", sa.Text),
        sa.Column("neighborhood", sa.Text),
        sa.Column("obfuscated_address", sa.Text),
        sa.Column("zone", sa.Text),
        sa.Column("priority", sa.SmallInteger),
        sa.Column("raw", sa.JSON, nullable=False),
        sa.Column("ingested_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_incidents_external_id", "incidents", ["external_id"], unique=True)
    op.create_index("ix_incidents_occurred_at", "incidents", ["occurred_at"])
    op.create_index(
        "ix_incidents_geom", "incidents", ["geom"], postgresql_using="gist"
    )

    op.create_table(
        "communities",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column(
            "kind",
            sa.Enum("apartment", "neighborhood", name="community_kind"),
            nullable=False,
        ),
        sa.Column("geom", geoalchemy2.Geometry("POLYGON", srid=4326), nullable=True),
        sa.Column("center", geoalchemy2.Geometry("POINT", srid=4326), nullable=False),
        sa.Column("radius_m", sa.Integer, nullable=False, server_default="600"),
        sa.Column("population_est", sa.Integer),
        sa.Column("address", sa.Text),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_communities_name", "communities", ["name"], unique=True)
    op.create_index(
        "ix_communities_center", "communities", ["center"], postgresql_using="gist"
    )
    op.create_index(
        "ix_communities_geom", "communities", ["geom"], postgresql_using="gist"
    )

    op.create_table(
        "community_scores",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True),
        sa.Column(
            "community_id",
            sa.BigInteger,
            sa.ForeignKey("communities.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("score", sa.Numeric(5, 2), nullable=False),
        sa.Column("grade", sa.Text, nullable=False),
        sa.Column("window_days", sa.Integer, nullable=False),
        sa.Column("incident_count", sa.Integer),
        sa.Column("violent_count", sa.Integer),
        sa.Column("property_count", sa.Integer),
        sa.Column("qol_count", sa.Integer),
        sa.Column("computed_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_community_scores_community_id", "community_scores", ["community_id"])
    op.create_index("ix_community_scores_computed_at", "community_scores", ["computed_at"])

    # Severity mapping: maps FinalCaseTypeGroup values → severity_class
    # Populated in data/severity_mappings.sql and seeded via migration
    op.create_table(
        "severity_mappings",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("type_group", sa.Text, nullable=False, unique=True),
        sa.Column(
            "severity_class",
            sa.Enum("violent", "property", "qol", "exclude", name="severity_class"),
            nullable=False,
        ),
    )

    # Seed severity mappings based on observed FinalCaseTypeGroup values
    # from the Tallahassee TOPS layer (NIBRS 2022-present).
    # Values discovered by inspecting layer schema 2026-07-24.
    op.execute("""
        INSERT INTO severity_mappings (type_group, severity_class) VALUES
        -- Violent
        ('Assault', 'violent'),
        ('Domestic', 'violent'),
        ('Homicide', 'violent'),
        ('Robbery', 'violent'),
        ('Sexual', 'violent'),
        ('Kidnapping', 'violent'),
        ('Weapons', 'violent'),
        -- Property
        ('Property', 'property'),
        ('Burglary', 'property'),
        ('Theft', 'property'),
        ('Auto Theft', 'property'),
        ('Fraud', 'property'),
        ('Arson', 'property'),
        ('Vandalism', 'property'),
        -- Quality of Life
        ('Code Violation', 'qol'),
        ('Disturbance', 'qol'),
        ('Drug', 'qol'),
        ('DUI', 'qol'),
        ('Mental Health', 'qol'),
        ('Suspicious', 'qol'),
        ('Trespass', 'qol'),
        ('Noise', 'qol'),
        ('Runaway', 'qol'),
        -- Exclude
        ('Other', 'exclude'),
        ('Traffic', 'exclude'),
        ('Administrative', 'exclude'),
        ('Animal', 'exclude'),
        ('Medical', 'exclude'),
        ('Fire', 'exclude'),
        ('Missing Person', 'exclude'),
        ('Vehicle', 'exclude'),
        ('Undefined', 'exclude'),
        -- Actual observed values from TOPS layer (2026-07-24)
        ('Health and Welfare', 'qol'),
        ('Threat', 'violent'),
        ('Assault/Homicide/Sex Related', 'violent'),
        ('Drugs/Alcohol', 'qol'),
        ('Juvenile', 'qol')
        ON CONFLICT (type_group) DO NOTHING
    """)


def downgrade() -> None:
    op.drop_table("severity_mappings")
    op.drop_table("community_scores")
    op.drop_table("communities")
    op.drop_table("incidents")
    op.execute("DROP TYPE IF EXISTS severity_class")
    op.execute("DROP TYPE IF EXISTS community_kind")
