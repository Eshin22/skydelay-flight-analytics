export interface Summary { flights: number; delay_pct: number; cancel_pct: number; carriers: number; airports: number; from_date: string; to_date: string }
export interface Hourly { hour: number; flights: number; delay_pct: number }
export interface Daily { flight_date: string; flights: number; delay_pct: number; cancel_pct: number }
export interface Carrier { name: string; carrier: string; flights: number; delay_pct: number; avg_arr_delay: number; cancel_pct: number }
export interface Airport { airport: string; city: string; departures: number; dep_delay_pct: number }
export interface Route { origin: string; dest: string; flights: number; delay_pct: number }
export interface Causes { carrier_min: number; weather_min: number; nas_min: number; security_min: number; late_aircraft_min: number }
export interface Meta { carriers: string[]; airports: string[] }
export interface Metrics { auc?: number; accuracy?: number; f1?: number; baseline_accuracy?: number }
export interface LiveFlight {
  icao24: string; callsign: string; country: string; lat: number; lon: number; alt_m: number; speed_kmh: number | null;
  heading: number | null; dist_km: number; bearing: number; direction: string; elevation_deg: number;
  approaching: boolean | null; airline: string | null; iata: string | null; delay_pct: number | null;
}
export interface LiveResponse { count: number; updated: number; radius_km: number; flights: LiveFlight[] }
export interface Prediction { delay_probability: number; risk: "low" | "medium" | "high" }
export interface PredictInput { carrier: string; origin: string; dest: string; month: number; dow: number; hour: number; distance: number }

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url); const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.detail ?? `Server error (${r.status})`); return d as T;
}
export const api = {
  summary: () => get<Summary>("/api/summary"),
  hourly: () => get<Hourly[]>("/api/hourly"),
  daily: () => get<Daily[]>("/api/daily"),
  carriers: () => get<Carrier[]>("/api/carriers"),
  airports: () => get<Airport[]>("/api/airports"),
  routes: () => get<Route[]>("/api/worst-routes"),
  causes: () => get<Causes[]>("/api/causes"),
  meta: () => get<Partial<Meta>>("/api/meta"),
  metrics: () => get<Metrics>("/api/metrics"),
  live: (lat: number, lon: number, radius: number) => get<LiveResponse>(`/api/live?lat=${lat}&lon=${lon}&radius_km=${radius}`),
  predict: async (b: PredictInput): Promise<Prediction> => {
    const r = await fetch("/api/predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
    const d = await r.json(); if (!r.ok) throw new Error(typeof d.detail === "string" ? d.detail : "Invalid input"); return d;
  },
};

// ---- drill-down endpoints ----
export const getJson = get;
export interface HeatCell { dow: number; hour: number; flights: number; delay_pct: number }
export interface CarrierX extends Carrier { name: string }
export interface AirlineDetail { info: CarrierX; hourly: { hour: number; delay_pct: number }[]; monthly: { month: string; flights: number; delay_pct: number }[];
  airports: { airport: string; flights: number; delay_pct: number }[]; causes: Causes[] }
export interface AirportInfo { airport: string; city: string; departures: number; dep_delay_pct: number; avg_dep_delay: number }
export interface AirportDetail { info: AirportInfo; hourly: { hour: number; flights: number; delay_pct: number }[];
  carriers: { carrier: string; flights: number; delay_pct: number }[]; destinations: { dest: string; city: string; flights: number; delay_pct: number }[] }
export interface RouteDetail { origin: string; dest: string; carriers: { carrier: string; name: string; flights: number; delay_pct: number; avg_delay: number; distance: number }[];
  hourly: { hour: number; flights: number; delay_pct: number }[] }
export const api2 = {
  heatmap: (carrier?: string, origin?: string) => get<HeatCell[]>(`/api/heatmap?${new URLSearchParams({ ...(carrier ? { carrier } : {}), ...(origin ? { origin } : {}) })}`),
  airline: (code: string) => get<AirlineDetail>(`/api/airline?code=${code}`),
  airport: (code: string) => get<AirportDetail>(`/api/airport?code=${code}`),
  airportList: () => get<AirportInfo[]>("/api/airport-list"),
  route: (o: string, d: string) => get<RouteDetail>(`/api/route?origin=${o}&dest=${d}`),
  names: () => get<Record<string, string>>("/api/carrier-names"),
  bestTime: async (b: object) => { const r = await fetch("/api/best-time", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
    const d = await r.json(); if (!r.ok) throw new Error(typeof d.detail === "string" ? d.detail : "Invalid input"); return d as { hour: number; probability: number }[]; },
};

export interface Leg { route: string; color: string; frm: string; to: string; dep: string; arr: string; stops: number; path: [number, number][] }
export interface Journey { depart: string; arrive: string; minutes: number; transfers: number; legs: Leg[] }
export interface Station { id: string; name: string }
export const transit = {
  info: () => get<{ network: string; available: boolean }>("/api/transit/info"),
  stations: (q: string, day: string) => get<Station[]>(`/api/transit/stations?q=${encodeURIComponent(q)}&day=${day}`),
  journey: (frm: string, to: string, depart: string, day: string) => get<Journey>(`/api/transit/journey?frm=${encodeURIComponent(frm)}&to=${encodeURIComponent(to)}&depart=${depart}&day=${day}`),
};

export interface LkTrain { dep: string; arr: string; duration: string; ends_at: string; number: string; type: string }
export interface LkRoute { source: string; trains: LkTrain[]; fares: Record<string, string>; km: number | null }
export interface LkData { available: boolean; source?: string; fetched?: string; routes: Record<string, LkRoute> }
export const lk = { trains: () => get<LkData>("/api/lk/trains") };

// ---- Spark statistics ----
export interface SparkStats { available: boolean; generated: string;
  meta: { spark_version: string; master: string; cores: number; driver_memory: string; rows: number; parquet_files: number; parquet_mb: number; compression: string; partitioned_by: string; columns: number; postgres_benchmarked: boolean };
  monthly: { month: number; flights: number; delay_pct: number }[];
  carriers: { carrier: string; flights: number; delay_pct: number; avg_dep_delay: number }[];
  origins: { origin: string; flights: number }[];
  distribution: { bucket: string; flights: number }[];
  hourly: { hour: number; flights: number; delay_pct: number }[];
  benchmark: Record<string, Record<string, { median_s: number; best_s: number; runs: number }>> }
export const spark = { stats: () => get<SparkStats>("/api/spark") };

export interface CacheInfo { backend: string; ttl_s: number; hits: number; misses: number; hit_rate: number | null; keys: number; used_memory?: string; redis_version?: string }
export const cacheApi = { info: () => get<CacheInfo>("/api/cache") };
