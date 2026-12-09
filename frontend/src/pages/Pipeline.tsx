import { ArrowRight, Database, Gauge, Globe, Layers, Server, Cpu, Download } from "lucide-react";
import { api } from "../api";
import { fmt, useFetch } from "../hooks";
import { Card, PageHeader, Stat } from "../ui";

const STACK: [string, string][] = [["PostgreSQL 18", "Warehouse, indexes and materialized views"], ["Python · pandas", "ETL: parse, clean, bulk-load with COPY"], ["scikit-learn", "HistGradientBoosting delay classifier"],
  ["FastAPI", "Typed REST API, validation, pooled connections"], ["Redis", "Response caching (in-memory fallback)"], ["React + TypeScript", "Multi-page UI, Recharts, Leaflet"], ["OpenSky Network", "Live aircraft positions"], ["Vite", "Fast builds, code-splitting ready"]];

export default function Pipeline() {
  const s = useFetch(api.summary); const m = useFetch(api.metrics); const h = useFetch(() => fetch("/api/health").then(r => r.json()) as Promise<{ cache: string; model_loaded: boolean }>);
  const node = (I: typeof Database, t: string, d: string) => <div className="node"><I size={18} /><b>{t}</b><small>{d}</small></div>;
  return <>
    <PageHeader title="Data Pipeline & Architecture" sub="How the data flows from raw government files to this dashboard." />
    <div className="grid g4 mb"><Stat label="Rows in warehouse" value={s.data ? fmt(s.data.flights) : "…"} /><Stat label="Cache backend" value={h.data?.cache ?? "…"} /><Stat label="Model loaded" value={h.data ? (h.data.model_loaded ? "Yes" : "No") : "…"} tone={h.data?.model_loaded ? "good" : "warn"} /><Stat label="Model AUC" value={m.data?.auc ?? "—"} /></div>
    <Card title="Architecture" className="mb"><div className="flow">
      {node(Download, "1 · Ingest", "BTS On-Time zips downloaded per month")}<span className="arr"><ArrowRight /></span>{node(Layers, "2 · Transform", "pandas cleaning & typing")}<span className="arr"><ArrowRight /></span>
      {node(Database, "3 · Store", "PostgreSQL COPY, indexes, materialized views")}<span className="arr"><ArrowRight /></span>{node(Cpu, "4 · Model", "Gradient boosting trained on SQL data")}<span className="arr"><ArrowRight /></span>
      {node(Server, "5 · Serve", "FastAPI + Redis cache")}<span className="arr"><ArrowRight /></span>{node(Globe, "6 · Visualise", "React dashboard + live OpenSky")}</div></Card>
    <Card title="Technology stack"><div className="grid g4">{STACK.map(([t, d]) => <div key={t} className="insight"><div className="ic"><Gauge size={18} /></div><div><b>{t}</b><small>{d}</small></div></div>)}</div></Card>
  </>;
}
