"""Load the bundled flight sample into the in-container PostgreSQL and build the materialized views."""
import gzip, psycopg2, sys
sys.path.insert(0, "src")
from config import PG
sql = open("src/schema.sql", encoding="utf-8").read()
marker = "DROP MATERIALIZED VIEW IF EXISTS mv_carrier_stats;"
tables, views = sql.split(marker)[0], marker + sql.split(marker)[1]
cols = "flight_date,carrier,flight_number,origin,origin_city,dest,dest_city,crs_dep_time,dep_delay,arr_delay,cancelled,cancel_code,diverted,distance,carrier_delay,weather_delay,nas_delay,security_delay,late_aircraft_delay"
c = psycopg2.connect(**PG); cur = c.cursor(); cur.execute(tables)
with gzip.open("data/flights_sample.csv.gz", "rt") as f: cur.copy_expert(f"COPY flights ({cols}) FROM STDIN WITH CSV", f)
cur.execute(views); c.commit(); cur.execute("SELECT count(*) FROM flights"); print("loaded rows:", cur.fetchone()[0])
