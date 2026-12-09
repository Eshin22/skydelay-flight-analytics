"""ETL: download BTS On-Time Performance zips, clean, bulk-load into PostgreSQL via COPY."""
import io, zipfile, pathlib, sys
import pandas as pd, psycopg2, requests
from config import PG, YEAR, MONTHS

DATA = pathlib.Path(__file__).resolve().parent.parent / "data"
URL = "https://transtats.bts.gov/PREZIP/On_Time_Reporting_Carrier_On_Time_Performance_1987_present_{y}_{m}.zip"
COLS = {"FlightDate":"flight_date","Reporting_Airline":"carrier","Flight_Number_Reporting_Airline":"flight_number",
        "Origin":"origin","OriginCityName":"origin_city","Dest":"dest","DestCityName":"dest_city",
        "CRSDepTime":"crs_dep_time","DepDelay":"dep_delay","ArrDelay":"arr_delay","Cancelled":"cancelled",
        "CancellationCode":"cancel_code","Diverted":"diverted","Distance":"distance","CarrierDelay":"carrier_delay",
        "WeatherDelay":"weather_delay","NASDelay":"nas_delay","SecurityDelay":"security_delay",
        "LateAircraftDelay":"late_aircraft_delay"}

def admin_connect(dbname):
    return psycopg2.connect(**{**PG, "dbname": dbname})

def ensure_db():
    c = admin_connect("postgres"); c.autocommit = True
    cur = c.cursor(); cur.execute("SELECT 1 FROM pg_database WHERE datname=%s", (PG["dbname"],))
    if not cur.fetchone(): cur.execute(f'CREATE DATABASE "{PG["dbname"]}"')
    c.close()

def fetch(y, m):
    DATA.mkdir(exist_ok=True); f = DATA / f"bts_{y}_{m}.zip"
    if not f.exists():
        print(f"downloading {y}-{m:02d} ...", flush=True)
        with requests.get(URL.format(y=y, m=m), stream=True, timeout=120) as r:
            r.raise_for_status()
            with open(f, "wb") as o:
                for ch in r.iter_content(1 << 20): o.write(ch)
    return f

def load_month(conn, y, m):
    z = zipfile.ZipFile(fetch(y, m))
    df = pd.read_csv(z.open(z.namelist()[0]), usecols=list(COLS), low_memory=False).rename(columns=COLS)
    df["cancelled"] = df["cancelled"].astype(bool); df["diverted"] = df["diverted"].astype(bool)
    df["flight_number"] = df["flight_number"].astype(str)
    df["crs_dep_time"] = df["crs_dep_time"].astype("Int64")
    buf = io.StringIO(); df.to_csv(buf, index=False, header=False); buf.seek(0)
    with conn.cursor() as cur:
        cur.execute("DELETE FROM flights WHERE flight_date >= %s AND flight_date < (%s::date + interval '1 month')",
                    (f"{y}-{m:02d}-01", f"{y}-{m:02d}-01"))
        cur.copy_expert(f"COPY flights ({','.join(COLS.values())}) FROM STDIN WITH (FORMAT csv)", buf)
    conn.commit(); print(f"loaded {y}-{m:02d}: {len(df):,} rows", flush=True)

def main():
    ensure_db()
    conn = admin_connect(PG["dbname"])
    with conn.cursor() as cur: cur.execute(open(pathlib.Path(__file__).with_name("schema.sql")).read().split("DROP MATERIALIZED VIEW IF EXISTS mv_carrier_stats;")[0])
    conn.commit()
    for m in MONTHS: load_month(conn, YEAR, m)
    sql = open(pathlib.Path(__file__).with_name("schema.sql")).read()
    with conn.cursor() as cur: cur.execute("DROP MATERIALIZED VIEW IF EXISTS mv_carrier_stats;" + sql.split("DROP MATERIALIZED VIEW IF EXISTS mv_carrier_stats;")[1])
    conn.commit(); print("materialized views built"); conn.close()

if __name__ == "__main__":
    main()
