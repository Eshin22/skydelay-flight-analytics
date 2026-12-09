import { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Lightbulb } from "lucide-react";
import { api, Metrics, Prediction } from "../api";
import { api2 } from "../api";
import { DAYS, hourLabel, pct, useFetch } from "../hooks";
import { Badge, Card, ErrorBox, Gauge, PageHeader, Stat } from "../ui";
import { AC, axis, grid, tip } from "../chartkit";

export default function Predictor() {
  const meta = useFetch(api.meta); const met = useFetch<Metrics>(api.metrics); const names = useFetch(api2.names);
  const [f, setF] = useState({ carrier: "", origin: "", dest: "", month: 7, dow: 5, hour: 17, distance: 800 });
  const [res, setRes] = useState<Prediction | null>(null); const [curve, setCurve] = useState<{ hour: number; probability: number }[]>([]); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { const m = meta.data; if (m?.carriers?.length) setF(p => ({ ...p, carrier: m.carriers![0], origin: m.airports![0], dest: m.airports![1] })); }, [meta.data]);
  const ready = !!meta.data?.carriers?.length;
  const set = (k: keyof typeof f, v: string | number) => setF(p => ({ ...p, [k]: v }));
  const run = async () => { setBusy(true); setErr(""); try { const { hour, ...rest } = f; const [p, c] = await Promise.all([api.predict(f), api2.bestTime(rest)]); setRes(p); setCurve(c); } catch (e) { setErr((e as Error).message); setRes(null); } setBusy(false); };
  const best = curve.length ? curve.reduce((a, b) => a.probability < b.probability ? a : b) : null;
  const cur = curve.find(c => c.hour === f.hour);
  const air = (meta.data?.airports ?? []);
  return <>
    <PageHeader title="Delay Predictor" sub="A gradient-boosting model trained on historical flights estimates the chance your flight arrives ≥15 minutes late.">
      {met.data?.auc && <><Badge tone="good">AUC {met.data.auc}</Badge><Badge>Accuracy {(met.data.accuracy! * 100).toFixed(1)}%</Badge></>}</PageHeader>
    {!ready && !meta.loading && <ErrorBox msg="The model is not trained yet. Run `python src/train.py` and restart the API." />}
    <div className="grid g2">
      <Card title="Your flight"><div className="form">
        <div className="field"><label>Airline</label><select value={f.carrier} onChange={e => set("carrier", e.target.value)}>{(meta.data?.carriers ?? []).map(c => <option key={c} value={c}>{names.data?.[c] ?? c} ({c})</option>)}</select></div>
        <div className="field"><label>From</label><select value={f.origin} onChange={e => set("origin", e.target.value)}>{air.map(a => <option key={a}>{a}</option>)}</select></div>
        <div className="field"><label>To</label><select value={f.dest} onChange={e => set("dest", e.target.value)}>{air.map(a => <option key={a}>{a}</option>)}</select></div>
        <div className="field"><label>Month</label><select value={f.month} onChange={e => set("month", +e.target.value)}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{new Date(2024, i).toLocaleString("en", { month: "long" })}</option>)}</select></div>
        <div className="field"><label>Weekday</label><select value={f.dow} onChange={e => set("dow", +e.target.value)}>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></div>
        <div className="field"><label>Departure hour: {hourLabel(f.hour)}</label><input type="range" min={5} max={23} value={f.hour} onChange={e => set("hour", +e.target.value)} /></div>
        <div className="field"><label>Distance (miles)</label><input type="number" min={50} max={6000} value={f.distance} onChange={e => set("distance", +e.target.value)} /></div></div>
        <button className="btn" style={{ marginTop: 16, width: "100%" }} disabled={!ready || busy} onClick={run}>{busy ? "Predicting…" : "Predict delay risk"}</button>{err && <p className="bad">{err}</p>}</Card>
      <Card title="Result">{res ? <><Gauge value={res.delay_probability} /><div style={{ textAlign: "center" }}><div className={"res-big " + (res.risk === "high" ? "bad" : res.risk === "medium" ? "warn" : "good")}>{res.risk.toUpperCase()} RISK</div>
        {best && best.hour !== f.hour && cur && <p className="mu"><Lightbulb size={14} style={{ verticalAlign: -2 }} /> Leaving at <b>{hourLabel(best.hour)}</b> would cut your risk from {pct(cur.probability * 100)} to {pct(best.probability * 100)}.</p>}
        {best && best.hour === f.hour && <p className="good">This is already the best departure hour for this flight.</p>}</div></> : <p className="mu">Fill in your flight and press <b>Predict</b>.</p>}</Card></div>
    {curve.length > 0 && <Card title="Best time to fly: delay probability by departure hour" className="mb" ><div style={{ marginTop: 16 }} />
      <ResponsiveContainer height={260}><AreaChart data={curve.map(c => ({ ...c, p: +(c.probability * 100).toFixed(1) }))}><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={AC} stopOpacity={.5} /><stop offset="100%" stopColor={AC} stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid {...grid} /><XAxis dataKey="hour" tickFormatter={hourLabel} {...axis} /><YAxis unit="%" {...axis} /><Tooltip {...tip} formatter={(v) => `${v}%`} labelFormatter={l => hourLabel(+l)} />
        <Area isAnimationActive={false} dataKey="p" stroke={AC} strokeWidth={2.5} fill="url(#g)" />{best && <ReferenceDot x={best.hour} y={+(best.probability * 100).toFixed(1)} r={7} fill="#22c55e" stroke="#fff" />}</AreaChart></ResponsiveContainer></Card>}
    {met.data?.auc && <div className="grid g4" style={{ marginTop: 16 }}><Stat label="Model AUC" value={met.data.auc} hint="ranking quality (0.5 = random)" /><Stat label="Accuracy" value={pct(met.data.accuracy! * 100)} hint={`baseline ${pct(met.data.baseline_accuracy! * 100)}`} /><Stat label="F1 score" value={met.data.f1 ?? "-"} /></div>}
  </>;
}
