import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight } from "lucide-react";
import { api2 } from "../api";
import { fmt, hourLabel, pct, useFetch } from "../hooks";
import { Badge, Card, delayTone, ErrorBox, PageHeader, Skeleton, Stat } from "../ui";
import { AC, axis, grid, tip } from "../chartkit";

const EXAMPLES = [["JFK", "LAX"], ["ATL", "ORD"], ["LAX", "SFO"], ["DFW", "DEN"], ["MIA", "JFK"]];

export default function Routes_() {
  const [sp, setSp] = useSearchParams(); const [o, setO] = useState(sp.get("o") ?? ""); const [d, setD] = useState(sp.get("d") ?? "");
  const ap = useFetch(api2.airportList); const origin = sp.get("o"), dest = sp.get("d");
  const r = useFetch(() => origin && dest ? api2.route(origin, dest) : Promise.resolve(null), [origin, dest]);
  useEffect(() => { setO(origin ?? ""); setD(dest ?? ""); }, [origin, dest]);
  const go = (a = o, b = d) => a.length === 3 && b.length === 3 && setSp({ o: a.toUpperCase(), d: b.toUpperCase() });
  const total = r.data?.carriers.reduce((t, c) => t + +c.flights, 0) ?? 0;
  const best = r.data ? [...r.data.carriers].filter(c => +c.flights >= 30).sort((a, b) => +a.delay_pct - +b.delay_pct)[0] : undefined;
  return <>
    <PageHeader title="Route Explorer" sub="Pick two airports to compare airlines and departure times on that route." />
    <Card className="mb"><datalist id="aps">{(ap.data ?? []).slice(0, 200).map(a => <option key={a.airport} value={a.airport}>{a.city}</option>)}</datalist>
      <div className="form" style={{ alignItems: "end" }}>
        <div className="field"><label>From</label><input list="aps" value={o} maxLength={3} placeholder="JFK" onChange={e => setO(e.target.value.toUpperCase())} /></div>
        <div className="field"><label>To</label><input list="aps" value={d} maxLength={3} placeholder="LAX" onChange={e => setD(e.target.value.toUpperCase())} onKeyDown={e => e.key === "Enter" && go()} /></div>
        <button className="btn" onClick={() => go()}>Analyse route</button></div>
      <div className="chips" style={{ marginTop: 12 }}><small>Try:</small>{EXAMPLES.map(([a, b]) => <span key={a + b} className="chip" onClick={() => { setO(a); setD(b); go(a, b); }}>{a} → {b}</span>)}</div></Card>
    {r.error && <ErrorBox msg={r.error} />}{r.loading && origin && <Skeleton h={300} />}
    {r.data && (r.data.carriers.length === 0 ? <Card>No flights found for {origin} → {dest} in this dataset.</Card> : <>
      <div className="grid g3 mb"><Stat label="Route" value={<>{r.data.origin} <ArrowRight size={22} style={{ verticalAlign: -3 }} /> {r.data.dest}</>} hint={`${r.data.carriers[0].distance} miles`} /><Stat label="Flights" value={fmt(total)} hint={`${r.data.carriers.length} airline(s)`} />
        {best && <Stat label="Most punctual" value={best.name} tone="good" hint={`${pct(best.delay_pct)} delayed`} />}</div>
      <div className="grid g2"><Card title="Airlines on this route"><table><thead><tr><th>Airline</th><th>Flights</th><th>Delayed</th><th>Avg delay</th></tr></thead><tbody>
        {r.data.carriers.map(c => <tr key={c.carrier}><td><b>{c.name}</b></td><td>{fmt(c.flights)}</td><td><Badge tone={delayTone(+c.delay_pct)}>{pct(c.delay_pct)}</Badge></td><td>{c.avg_delay} min</td></tr>)}</tbody></table></Card>
        <Card title="Delay by scheduled departure hour"><ResponsiveContainer height={250}><BarChart data={r.data.hourly}><CartesianGrid {...grid} /><XAxis dataKey="hour" tickFormatter={hourLabel} {...axis} /><YAxis unit="%" {...axis} /><Tooltip {...tip} formatter={(v) => `${v}%`} labelFormatter={l => hourLabel(+l)} /><Bar isAnimationActive={false} dataKey="delay_pct" fill={AC} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></Card></div></>)}
  </>;
}
