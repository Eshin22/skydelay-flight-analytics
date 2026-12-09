"""FastAPI service: analytics endpoints (Redis-cached) + ML delay prediction + dashboard."""
import json, math, pathlib, time, requests, joblib, pandas as pd, psycopg2.pool
from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from config import PG, REDIS_URL, CACHE_TTL

ROOT = pathlib.Path(__file__).resolve().parent.parent
app = FastAPI(title="Flight Delay Analytics", version="1.0")
pool = psycopg2.pool.ThreadedConnectionPool(1, 8, **PG)
try:
    import redis; rds = redis.from_url(REDIS_URL, socket_connect_timeout=1); rds.ping(); CACHE = "redis"
except Exception:
    rds, CACHE, _mem = None, "memory", {}
STATS = dict(hits=0, misses=0)
bundle = joblib.load(ROOT / "models" / "delay_model.joblib") if (ROOT / "models" / "delay_model.joblib").exists() else None

def _jsonable(o):
    try: return float(o)
    except (TypeError, ValueError): return str(o)

def query(sql, params=None):
    key = "q:" + sql + str(params)
    if rds:
        hit = rds.get(key)
        if hit: STATS["hits"] += 1; return json.loads(hit)
    elif key in _mem and time.time() - _mem[key][0] < CACHE_TTL: STATS["hits"] += 1; return _mem[key][1]
    STATS["misses"] += 1
    conn = pool.getconn()
    try: rows = pd.read_sql(sql, conn, params=params).to_dict("records")
    except Exception:
        conn.rollback(); raise
    finally: pool.putconn(conn)
    rows = json.loads(json.dumps(rows, default=_jsonable))
    if rds: rds.setex(key, CACHE_TTL, json.dumps(rows))
    else: _mem[key] = (time.time(), rows)
    return rows

@app.get("/api/health")
def health(): return dict(status="ok", cache=CACHE, model_loaded=bundle is not None)
@app.get("/api/cache")
def cache_info():
    t = STATS["hits"] + STATS["misses"]; out = dict(backend=CACHE, ttl_s=CACHE_TTL, hits=STATS["hits"], misses=STATS["misses"],
        hit_rate=round(100 * STATS["hits"] / t, 1) if t else None)
    if rds:
        try:
            info = rds.info(); out.update(keys=rds.dbsize(), used_memory=info.get("used_memory_human"), redis_version=info.get("redis_version"))
        except Exception: out["backend"] = "redis (unreachable)"
    else: out.update(keys=len(_mem))
    return out
@app.get("/api/summary")
def summary(): return query("SELECT count(*) AS flights, round(100.0*avg((arr_delay>=15)::int) FILTER (WHERE NOT cancelled AND NOT diverted),2) AS delay_pct, round(100.0*avg(cancelled::int),2) AS cancel_pct, count(DISTINCT carrier) AS carriers, count(DISTINCT origin) AS airports, min(flight_date) AS from_date, max(flight_date) AS to_date FROM flights")[0]
@app.get("/api/carriers")
def carriers(): return [{**r, "name": CARRIER_NAMES.get(r["carrier"], r["carrier"])} for r in query("SELECT * FROM mv_carrier_stats ORDER BY flights DESC")]
@app.get("/api/airports")
def airports(limit: int = 20): return query("SELECT * FROM mv_airport_stats WHERE departures > 5000 ORDER BY dep_delay_pct DESC LIMIT %(l)s", {"l": min(limit, 100)})
@app.get("/api/hourly")
def hourly(): return query("SELECT * FROM mv_hourly")
@app.get("/api/daily")
def daily(): return query("SELECT * FROM mv_daily")
@app.get("/api/causes")
def causes(): return query("SELECT * FROM mv_delay_causes")
@app.get("/api/worst-routes")
def worst_routes(min_flights: int = 1000): return query("SELECT origin, dest, count(*) AS flights, round(100.0*avg((arr_delay>=15)::int),2) AS delay_pct FROM flights WHERE NOT cancelled AND NOT diverted AND arr_delay IS NOT NULL GROUP BY origin, dest HAVING count(*) >= %(m)s ORDER BY delay_pct DESC LIMIT 15", {"m": max(100, min_flights)})
@app.get("/api/meta")
def meta(): return dict(carriers=bundle["cats"]["carrier"], airports=[x for x in bundle["cats"]["origin"] if x != "OTHER"]) if bundle else {}

def _code(col, value):
    cats = bundle["cats"][col]
    if value in cats: return cats.index(value)
    if "OTHER" in cats and col != "carrier": return cats.index("OTHER")  # rare airport
    raise HTTPException(422, f"unknown {col}: {value}")
@app.get("/api/metrics")
def metrics():
    f = ROOT / "models" / "metrics.json"
    return json.loads(f.read_text()) if f.exists() else {}

class Flight(BaseModel):
    carrier: str; origin: str; dest: str
    month: int = Field(ge=1, le=12); dow: int = Field(ge=1, le=7); hour: int = Field(ge=0, le=23)
    distance: float = Field(gt=0, le=6000)

@app.post("/api/predict")
def predict(f: Flight):
    if not bundle: raise HTTPException(503, "model not trained")
    row = f.model_dump()
    for c in ("carrier", "origin", "dest"): row[c] = _code(c, row[c])
    p = float(bundle["model"].predict_proba(pd.DataFrame([row])[bundle["features"]])[0, 1])
    return dict(delay_probability=round(p, 4), risk="high" if p > .35 else "medium" if p > .2 else "low")


# ---------------- Live flights near the user (adsb.lol, OpenSky fallback) ----------------
ICAO_AIRLINES = {"UAL":("UA","United"),"DAL":("DL","Delta"),"AAL":("AA","American"),"SWA":("WN","Southwest"),
    "JBU":("B6","JetBlue"),"ASA":("AS","Alaska"),"NKS":("NK","Spirit"),"FFT":("F9","Frontier"),"SKW":("OO","SkyWest"),
    "RPA":("YX","Republic"),"ENY":("MQ","Envoy"),"EDV":("9E","Endeavor"),"AAY":("G4","Allegiant"),"HAL":("HA","Hawaiian"),
    "QXE":("QX","Horizon"),"FDX":(None,"FedEx"),"UPS":(None,"UPS"),"BAW":(None,"British Airways"),"DLH":(None,"Lufthansa"),
    "AFR":(None,"Air France"),"KLM":(None,"KLM"),"UAE":(None,"Emirates"),"ACA":(None,"Air Canada"),"QTR":(None,"Qatar")}
_live = {}

def _hav(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2); dl = math.radians(lon2 - lon1)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(a))

def _bearing(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2); dl = math.radians(lon2 - lon1)
    y = math.sin(dl) * math.cos(p2); x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360) % 360

def _from_adsblol(ac):
    """Convert adsb.lol aircraft to OpenSky-style state vectors (units: m, m/s)."""
    out = []
    for a in ac:
        if a.get("lat") is None or a.get("lon") is None: continue
        ab = a.get("alt_baro"); ground = ab == "ground"
        alt = None if ground or ab is None else ab * 0.3048
        ag = a.get("alt_geom"); gs = a.get("gs"); br = a.get("baro_rate")
        out.append([a.get("hex"), (a.get("flight") or "").strip(), None, None, None, a["lon"], a["lat"], alt, ground,
                    gs * 0.5144 if gs is not None else None, a.get("track"), br * 0.00508 if br is not None else None,
                    None, ag * 0.3048 if ag is not None else None, a.get("squawk"), None, None, a.get("t"), a.get("r")])
    return out

def _compass(b): return ["N","NE","E","SE","S","SW","W","NW"][int((b + 22.5) // 45) % 8]

@app.get("/api/live")
def live_flights(lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180), radius_km: int = Query(80, ge=10, le=200)):
    lat, lon = float(lat), float(lon); radius_km = max(10, min(int(radius_km), 200))
    key = (round(lat, 1), round(lon, 1), radius_km)
    if key in _live and time.time() - _live[key][0] < 15: raw, src = _live[key][1], _live[key][2]
    else:
        raw = None; src = None
        try:  # primary: adsb.lol (open ADS-B community data, good coverage incl. South Asia)
            r = requests.get(f"https://api.adsb.lol/v2/point/{lat:.4f}/{lon:.4f}/{min(250, int(radius_km / 1.852) + 1)}",
                             timeout=10, headers={"User-Agent": "SkyDelay-student-project"})
            r.raise_for_status(); raw = _from_adsblol(r.json().get("ac") or []); src = "adsb.lol"
        except (requests.RequestException, ValueError):
            pass
        if not raw:  # fallback: OpenSky
            dlat = radius_km / 111.0; dlon = radius_km / (111.0 * max(math.cos(math.radians(lat)), 0.1))
            try:
                r = requests.get("https://opensky-network.org/api/states/all", timeout=12,
                    params=dict(lamin=lat - dlat, lamax=lat + dlat, lomin=lon - dlon, lomax=lon + dlon))
                if r.status_code == 429 and raw is None: raise HTTPException(429, "Live data rate limit reached - retry in a minute")
                r.raise_for_status(); raw = r.json().get("states") or []; src = "opensky"
            except requests.RequestException:
                if key in _live: raw, src = _live[key][1], _live[key][2]
                elif raw is None: raise HTTPException(502, "Live flight feed unavailable")
        _live[key] = (time.time(), raw, src)
    try: stats = {r["carrier"]: r for r in query("SELECT carrier, delay_pct, cancel_pct FROM mv_carrier_stats")}
    except Exception: stats = {}
    out = []
    for st in raw:
        plon, plat, alt, vel, trk = st[5], st[6], st[7] if st[7] is not None else st[13], st[9], st[10]
        if plon is None or plat is None or st[8]: continue
        d = _hav(lat, lon, plat, plon)
        if d > radius_km: continue
        call = (st[1] or "").strip(); icao = call[:3] if call[:3].isalpha() and len(call) > 3 else ""
        iata, name = ICAO_AIRLINES.get(icao, (None, None))
        toward = None
        if trk is not None:
            diff = abs((trk - _bearing(plat, plon, lat, lon) + 180) % 360 - 180); toward = diff < 60
        alt_m = max(alt or 0, 0)
        out.append(dict(icao24=st[0], callsign=call or st[0], country=st[2], lat=plat, lon=plon, alt_m=round(alt_m),
            speed_kmh=round(vel * 3.6) if vel is not None else None, heading=round(trk) if trk is not None else None,
            vrate=st[11], dist_km=round(d, 1), bearing=round(_bearing(lat, lon, plat, plon)),
            direction=_compass(_bearing(lat, lon, plat, plon)),
            elevation_deg=round(math.degrees(math.atan2(alt_m, d * 1000)), 1), approaching=toward,
            aircraft_type=st[17] if len(st) > 17 else None, registration=st[18] if len(st) > 18 else None, airline=name, iata=iata, delay_pct=(float(stats[iata]["delay_pct"]) if iata in stats else None)))
    out.sort(key=lambda f: f["dist_km"])
    return dict(count=len(out), center=dict(lat=lat, lon=lon), radius_km=radius_km, updated=int(time.time()), source=src, flights=out)

# ---------------- Drill-down analytics ----------------
CARRIER_NAMES = {"WN":"Southwest","AA":"American","DL":"Delta","UA":"United","OO":"SkyWest","YX":"Republic","MQ":"Envoy","NK":"Spirit",
    "B6":"JetBlue","AS":"Alaska","OH":"PSA","9E":"Endeavor","F9":"Frontier","G4":"Allegiant","HA":"Hawaiian","QX":"Horizon","MX":"Breeze"}
CODE = Query(..., pattern="^[A-Z0-9]{2,3}$")
OK = "NOT cancelled AND NOT diverted AND arr_delay IS NOT NULL"

@app.get("/api/carrier-names")
def carrier_names(): return CARRIER_NAMES

@app.get("/api/heatmap")
def heatmap(carrier: str | None = Query(None, pattern="^[A-Z0-9]{2,3}$"), origin: str | None = Query(None, pattern="^[A-Z0-9]{3}$")):
    return query(f"""SELECT EXTRACT(isodow FROM flight_date)::int AS dow, (crs_dep_time/100) AS hour, count(*) AS flights,
        round(100.0*avg((arr_delay>=15)::int),1) AS delay_pct FROM flights WHERE {OK} AND crs_dep_time IS NOT NULL
        AND (%(c)s::text IS NULL OR carrier=%(c)s) AND (%(o)s::text IS NULL OR origin=%(o)s) GROUP BY 1,2 ORDER BY 1,2""", {"c": carrier, "o": origin})

@app.get("/api/airline")
def airline(code: str = CODE):
    base = query("SELECT * FROM mv_carrier_stats WHERE carrier=%(c)s", {"c": code})
    if not base: raise HTTPException(404, "Unknown airline")
    p = {"c": code}
    return dict(info={**base[0], "name": CARRIER_NAMES.get(code, code)},
        hourly=query(f"SELECT (crs_dep_time/100) AS hour, round(100.0*avg((arr_delay>=15)::int),1) AS delay_pct FROM flights WHERE carrier=%(c)s AND {OK} AND crs_dep_time IS NOT NULL GROUP BY 1 ORDER BY 1", p),
        monthly=query(f"SELECT to_char(date_trunc('month',flight_date),'YYYY-MM') AS month, count(*) AS flights, round(100.0*avg((arr_delay>=15)::int),1) AS delay_pct FROM flights WHERE carrier=%(c)s AND {OK} GROUP BY 1 ORDER BY 1", p),
        airports=query(f"SELECT origin AS airport, count(*) AS flights, round(100.0*avg((arr_delay>=15)::int),1) AS delay_pct FROM flights WHERE carrier=%(c)s AND {OK} GROUP BY 1 ORDER BY 2 DESC LIMIT 8", p),
        causes=query("SELECT * FROM mv_delay_causes WHERE carrier=%(c)s", p))

@app.get("/api/airport")
def airport(code: str = Query(..., pattern="^[A-Z0-9]{3}$")):
    base = query("SELECT * FROM mv_airport_stats WHERE airport=%(a)s", {"a": code})
    if not base: raise HTTPException(404, "Unknown airport")
    p = {"a": code}
    return dict(info=base[0],
        hourly=query("SELECT (crs_dep_time/100) AS hour, count(*) AS flights, round(100.0*avg((dep_delay>=15)::int),1) AS delay_pct FROM flights WHERE origin=%(a)s AND NOT cancelled AND dep_delay IS NOT NULL AND crs_dep_time IS NOT NULL GROUP BY 1 ORDER BY 1", p),
        carriers=query(f"SELECT carrier, count(*) AS flights, round(100.0*avg((dep_delay>=15)::int),1) AS delay_pct FROM flights WHERE origin=%(a)s AND NOT cancelled AND dep_delay IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 8", p),
        destinations=query(f"SELECT dest, max(dest_city) AS city, count(*) AS flights, round(100.0*avg((arr_delay>=15)::int),1) AS delay_pct FROM flights WHERE origin=%(a)s AND {OK} GROUP BY 1 ORDER BY 3 DESC LIMIT 10", p))

@app.get("/api/airport-list")
def airport_list(): return query("SELECT airport, city, departures, dep_delay_pct, avg_dep_delay FROM mv_airport_stats ORDER BY departures DESC")

@app.get("/api/route")
def route(origin: str = Query(..., pattern="^[A-Z0-9]{3}$"), dest: str = Query(..., pattern="^[A-Z0-9]{3}$")):
    p = {"o": origin, "d": dest}
    rows = query(f"SELECT carrier, count(*) AS flights, round(100.0*avg((arr_delay>=15)::int),1) AS delay_pct, round(avg(arr_delay)::numeric,1) AS avg_delay, round(avg(distance)::numeric) AS distance FROM flights WHERE origin=%(o)s AND dest=%(d)s AND {OK} GROUP BY 1 ORDER BY 2 DESC", p)
    return dict(origin=origin, dest=dest, carriers=[{**r, "name": CARRIER_NAMES.get(r["carrier"], r["carrier"])} for r in rows],
        hourly=query(f"SELECT (crs_dep_time/100) AS hour, count(*) AS flights, round(100.0*avg((arr_delay>=15)::int),1) AS delay_pct FROM flights WHERE origin=%(o)s AND dest=%(d)s AND {OK} AND crs_dep_time IS NOT NULL GROUP BY 1 ORDER BY 1", p))

class BestTime(BaseModel):
    carrier: str; origin: str; dest: str
    month: int = Field(ge=1, le=12); dow: int = Field(ge=1, le=7); distance: float = Field(gt=0, le=6000)

@app.post("/api/best-time")
def best_time(b: BestTime):
    if not bundle: raise HTTPException(503, "model not trained")
    rows = []
    codes = {c: _code(c, getattr(b, c)) for c in ("carrier", "origin", "dest")}
    for h in range(5, 24):
        r = dict(**codes, month=b.month, dow=b.dow, hour=h, distance=b.distance)
        rows.append(r)
    pr = bundle["model"].predict_proba(pd.DataFrame(rows)[bundle["features"]])[:, 1]
    return [dict(hour=5 + i, probability=round(float(p), 4)) for i, p in enumerate(pr)]

# ---------------- Transit journey planner (GTFS) ----------------
import os
from transit import Planner
_planners = {}
GTFS_ZIP = pathlib.Path(os.getenv("GTFS_ZIP", ROOT / "data" / "gtfs" / "nyc.zip"))
GTFS_NAME = os.getenv("GTFS_NAME", "New York City Subway")

def _planner(day):
    if not GTFS_ZIP.exists(): raise HTTPException(503, "No GTFS feed installed")
    if day not in _planners: _planners[day] = Planner(GTFS_ZIP, day)
    return _planners[day]

@app.get("/api/transit/info")
def transit_info(): return dict(network=GTFS_NAME, available=GTFS_ZIP.exists())

@app.get("/api/transit/stations")
def transit_stations(q: str = Query("", max_length=40), day: str = Query("weekday", pattern="^(weekday|saturday|sunday)$")): return _planner(day).stations(q)

@app.get("/api/transit/journey")
def transit_journey(frm: str = Query(..., max_length=20), to: str = Query(..., max_length=20), depart: str = Query("08:00", pattern="^[0-2][0-9]:[0-5][0-9]$"),
                    day: str = Query("weekday", pattern="^(weekday|saturday|sunday)$")):
    p = _planner(day)
    if frm not in p.names or to not in p.names: raise HTTPException(404, "Unknown station")
    h, m = depart.split(":"); res = p.journey(frm, to, int(h) * 3600 + int(m) * 60)
    if not res: raise HTTPException(404, "No route found after that time")
    return res

# ---------------- Sri Lanka direct trains (locally fetched, not redistributed) ----------------
LK_FILE = ROOT / "data" / "lk" / "trains.json"

@app.get("/api/spark")
def spark_stats():
    f = ROOT / "data" / "spark_stats.json"
    if not f.exists(): return dict(available=False)
    return dict(available=True, **json.loads(f.read_text(encoding="utf-8")))

@app.get("/api/lk/trains")
def lk_trains():
    if not LK_FILE.exists(): return dict(available=False, routes={})
    d = json.loads(LK_FILE.read_text(encoding="utf-8"))
    return dict(available=True, source=d["source"], fetched=d["fetched"], routes={k.strip(): v for k, v in d["routes"].items()})

DIST = ROOT / "frontend" / "dist"
if DIST.exists():  # serve the built React app (run `npm run build` in frontend/)
    app.mount("/", StaticFiles(directory=DIST, html=True), name="ui")
