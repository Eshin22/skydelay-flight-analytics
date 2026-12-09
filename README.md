# Flight Delay Analytics & Prediction Platform

End-to-end data engineering project on the US DOT On-Time Performance dataset (millions of flights).

```
BTS zip files -> ETL (pandas + PostgreSQL COPY) -> PostgreSQL 18 (indexes + materialized views)
                                                      |-> scikit-learn model (HistGradientBoosting)
                                                      |-> FastAPI  <-> Redis cache (memory fallback)
                                                                  -> React + TypeScript dashboard (Leaflet live map, Recharts) + /api/predict + /api/live (OpenSky)
```

## Run
```powershell
pip install -r requirements.txt
$env:PGPASSWORD = '<your password>'      # secrets only via environment
python src/etl.py                         # download + load + build materialized views
python src/train.py                       # train and evaluate model -> models/
(cd frontend; npm install; npm run build)   # build the React UI once
python -m uvicorn api:app --app-dir src --port 8000   # dev UI with hot reload: cd frontend; npm run dev
# open http://localhost:8000   (API docs at /docs)
```
Optional: run `start-redis.cmd` in a Command Prompt (downloads a portable Redis for Windows, no Docker or admin needed) and the API uses it automatically on restart. `/api/health` shows the active cache and `/api/cache` shows hits, misses and memory.

## Highlights
- Idempotent monthly loads with bulk `COPY` (~600k rows/month)
- Pre-aggregated materialized views for sub-10 ms dashboard queries
- Redis response caching with graceful in-memory fallback
- ML delay-risk model evaluated against a majority-class baseline (see `models/metrics.json`)
- Config via environment variables; no secrets in code
