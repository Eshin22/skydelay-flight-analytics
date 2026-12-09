import { ArrowRight, Database, Globe, Layers, Server, Cpu, Download } from "lucide-react";
import { api, cacheApi } from "../api";
import { fmt, useFetch } from "../hooks";
import { Card, PageHeader, Stat } from "../ui";
import { TechLogo } from "../logos";

const STACK: { id: string; name: string; desc: string }[] = [
  { id: "postgres", name: "PostgreSQL 18", desc: "Warehouse, indexes and materialized views" },
  { id: "python", name: "Python · pandas", desc: "ETL: parse, clean, bulk-load with COPY" },
  { id: "spark", name: "Apache Spark", desc: "Parquet data lake, ETL and engine benchmarks" },
  { id: "sklearn", name: "scikit-learn", desc: "HistGradientBoosting delay classifier" },
  { id: "fastapi", name: "FastAPI", desc: "Typed REST API, validation, pooled connections" },
  { id: "redis", name: "Redis", desc: "Response caching (in-memory fallback)" },
  { id: "docker", name: "Docker", desc: "Runs Redis; Dockerfile for deployment" },
  { id: "react", name: "React + TypeScript", desc: "Multi-page UI, Recharts, Leaflet" },
  { id: "vite", name: "Vite", desc: "Fast builds, code-splitting ready" },
  { id: "radar", name: "adsb.lol · OpenSky", desc: "Live aircraft positions (open ADS-B data)" },
];

export default function Pipeline() {
  const s = useFetch(api.summary); const m = useFetch(api.metrics); const c = useFetch(cacheApi.info); const h = useFetch(() => fetch("/api/health").then(r => r.json()) as Promise<{ cache: string; model_loaded: boolean }>);
  const node = (I: typeof Database, t: string, d: string) => <div className="node"><I size={18} /><b>{t}</b><small>{d}</small></div>;
  return <>
    <PageHeader title="Data Pipeline & Architecture" sub="How the data flows from raw government files to this dashboard." />
    <div className="grid g4 mb"><Stat label="Rows in warehouse" value={s.data ? fmt(s.data.flights) : "…"} /><Stat label="Cache backend" value={h.data?.cache ?? "…"} /><Stat label="Model loaded" value={h.data ? (h.data.model_loaded ? "Yes" : "No") : "…"} tone={h.data?.model_loaded ? "good" : "warn"} /><Stat label="Model AUC" value={m.data?.auc ?? "—"} /></div>
    <Card title="Architecture" className="mb"><div className="flow">
      {node(Download, "1 · Ingest", "BTS On-Time zips downloaded per month")}<span className="arr"><ArrowRight /></span>{node(Layers, "2 · Transform", "pandas cleaning & typing")}<span className="arr"><ArrowRight /></span>
      {node(Database, "3 · Store", "PostgreSQL COPY, indexes, materialized views")}<span className="arr"><ArrowRight /></span>{node(Cpu, "4 · Model", "Gradient boosting trained on SQL data")}<span className="arr"><ArrowRight /></span>
      {node(Server, "5 · Serve", "FastAPI + Redis cache")}<span className="arr"><ArrowRight /></span>{node(Globe, "6 · Visualise", "React dashboard + live ADS-B")}</div></Card>
    <Card title="Redis cache (live)" className="mb"><div className="grid g4">
      <Stat label="Backend" value={c.data ? (c.data.backend === "redis" ? `Redis ${c.data.redis_version ?? ""}` : c.data.backend) : "…"} hint={c.data ? `TTL ${c.data.ttl_s}s` : ""} tone={c.data?.backend === "redis" ? "good" : "warn"} />
      <Stat label="Cached queries" value={c.data ? fmt(c.data.keys) : "…"} hint={c.data?.used_memory ? `${c.data.used_memory} used` : ""} />
      <Stat label="Hit rate" value={c.data?.hit_rate != null ? `${c.data.hit_rate}%` : "—"} hint={c.data ? `${fmt(c.data.hits)} hits · ${fmt(c.data.misses)} misses` : ""} />
      <Stat label="Why" value="Speed" hint="Repeat dashboard queries skip PostgreSQL" /></div></Card>
    <Card title="Technology stack"><div className="grid g4">{STACK.map(t => <div key={t.id} className="insight"><TechLogo id={t.id} /><div><b>{t.name}</b><small>{t.desc}</small></div></div>)}</div></Card>
  </>;
}
