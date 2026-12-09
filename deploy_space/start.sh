#!/bin/bash
set -e
export PATH="$(ls -d /usr/lib/postgresql/*/bin | head -1):$PATH"
PGDATA=/home/user/pgdata
initdb -D "$PGDATA" -A trust -U user >/dev/null
pg_ctl -D "$PGDATA" -o "-p 5433 -k /tmp -c listen_addresses=localhost" -l /tmp/pg.log -w start
createdb -h localhost -p 5433 flight_analytics
python init_db.py
exec python -m uvicorn api:app --app-dir src --host 0.0.0.0 --port 7860
