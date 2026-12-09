"""Configuration - all secrets come from environment variables, never from files."""
import os

PG = dict(
    host=os.getenv("PGHOST", "localhost"),
    port=int(os.getenv("PGPORT", "5433")),
    user=os.getenv("PGUSER", "postgres"),
    password=os.environ.get("PGPASSWORD", ""),
    dbname=os.getenv("PGDATABASE", "flight_analytics"),
)
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
CACHE_TTL = int(os.getenv("CACHE_TTL", "300"))
YEAR = int(os.getenv("BTS_YEAR", "2024"))
MONTHS = [int(m) for m in os.getenv("BTS_MONTHS", "1,2,3,4,5,6").split(",")]
