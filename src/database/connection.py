"""Database connection and session management."""
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os
from dotenv import load_dotenv

load_dotenv()

# Database URL - designed to be Postgres-portable, using SQLite for development
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./data/fraud_detection.db",  # SQLite for dev
)

# Create engine
engine = create_engine(DATABASE_URL, echo=False)

# Create session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base class for models
Base = declarative_base()


# Dependency for getting DB session
def get_db():
    """Dependency that yields database sessions."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Initialize database - create tables and apply safe additive migrations."""
    from . import models  # noqa: F401
    from sqlalchemy import inspect, text

    Base.metadata.create_all(bind=engine)

    # Safe additive column migration for existing transactions table
    inspector = inspect(engine)
    if "transactions" in inspector.get_table_names():
        existing_cols = {col["name"] for col in inspector.get_columns("transactions")}
        additive_cols = {
            "merchant": "VARCHAR(200)",
            "category": "VARCHAR(120)",
            "source": "VARCHAR(60) DEFAULT 'api'",
            "idempotency_key": "VARCHAR(128)",
            "reviewed_by": "VARCHAR(120)",
            "decision_locked": "BOOLEAN DEFAULT 0 NOT NULL",
            "risk_level": "VARCHAR(20)",
            "prediction_timestamp": "DATETIME",
            "ground_truth_label": "BOOLEAN",
        }
        with engine.begin() as conn:
            for col_name, col_type in additive_cols.items():
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE transactions ADD COLUMN {col_name} {col_type}"))


def drop_db():
    """Drop all tables - for development only."""
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        Base.metadata.drop_all(bind=engine)