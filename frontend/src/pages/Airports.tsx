import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowLeft, Search } from "lucide-react";
import { api2 } from "../api";
import { fmt, hourLabel, pct, useFetch } from "../hooks";
import { Badge, Card, delayTone, ErrorBox, Heatmap, PageHeader, Skeleton, Stat } from "../ui";
import { AC, AC2, axis, grid, tip } from "../chartkit";

export function Airports() {
  const { data, error } = useFetch(api2.airportList); const nav = useNavigate(); const [q, setQ] = useState(""); const [sort, setSort] = useState<"departures" | "dep_delay_pct">("departures"); const [big, setBig] = useState(true);
  const rows = useMemo(() => (data ?? []).filter(a => (!big || +a.departures > 5000) && (a.airport + a.city).toLowerCase().includes(q.toLowerCase())).sort((a, b) => +b[sort] - +a[sort]).slice(0, 100), [data, q, sort, big]);
  if (error) return <ErrorBox msg={error} />;
  return <>
    <PageHeader title="Airports" sub="Find any US airport and see how reliable its departures are.">
      <div className="search" style={{ cursor: "text" }}><Search size={15} /><input style={{ border: 0, background: "transparent", padding: 0 }} placeholder="Search code or city…" value={q} onChange={e => setQ(e.target.value)} /></div>
      <select value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="departures">Sort: busiest</option><option value="dep_delay_pct">Sort: most delayed</option></select>
      <span className={"chip" + (big ? " on" : "")} onClick={() => setBig(!big)}>Major airports only</span></PageHeader>
    <Card>{!data ? <Skeleton h={400} /> : <table><thead><tr><th>Airport</th><th>City</th><th>Departures</th><th>Delayed departures</th><th>Avg dep. delay</th></tr></thead><tbody>
      {rows.map(a => <tr className="click" key={a.airport} onClick={() => nav(`/airports/${a.airport}`)}><td><b>{a.airport}</b></td><td>{a.city}</td><td>{fmt(a.departures)}</td><td><Badge tone={delayTone(+a.dep_delay_pct)}>{pct(a.dep_delay_pct)}</Badge></td><td>{a.avg_dep_delay} min</td></tr>)}</tbody></table>}</Card>
  </>;
}

export function AirportDetailPage() {
  const { code = "" } = useParams(); const { data, error } = useFetch(() => api2.airport(code), [code]); const hm = useFetch(() => api2.heatmap(undefined, code), [code]);
  if (error) return <ErrorBox msg={error} />; if (!data) return <Skeleton h={500} />; const i = data.info;
  return <>
    <Link to="/airports" className="mu"><ArrowLeft size={14} style={{ verticalAlign: -2 }} /> All airports</Link>
    <PageHeader title={`${i.airport} — ${i.city}`} sub={`${fmt(i.departures)} departures analysed`} />
    <div className="grid g3 mb"><Stat label="Delayed departures" value={pct(i.dep_delay_pct)} tone={delayTone(+i.dep_delay_pct)} /><Stat label="Avg departure delay" value={`${i.avg_dep_delay} min`} /><Stat label="Departures" value={fmt(i.departures)} /></div>
    <Card title="When is this airport worst? (weekday × hour, arrivals from here)" className="mb">{hm.data ? <Heatmap cells={hm.data} /> : <Skeleton h={230} />}</Card>
    <div className="grid g2 mb">
      <Card title="Departure delay by hour"><ResponsiveContainer height={250}><BarChart data={data.hourly}><CartesianGrid {...grid} /><XAxis dataKey="hour" tickFormatter={hourLabel} {...axis} /><YAxis unit="%" {...axis} /><Tooltip {...tip} formatter={(v) => `${v}%`} labelFormatter={l => hourLabel(+l)} /><Bar isAnimationActive={false} dataKey="delay_pct" fill={AC2} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></Card>
      <Card title="Airlines at this airport"><ResponsiveContainer height={250}><BarChart data={data.carriers} layout="vertical"><CartesianGrid {...grid} horizontal={false} vertical /><XAxis type="number" unit="%" {...axis} /><YAxis type="category" dataKey="carrier" width={40} {...axis} /><Tooltip {...tip} formatter={(v) => `${v}%`} /><Bar isAnimationActive={false} dataKey="delay_pct" fill={AC} radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></Card></div>
    <Card title="Top destinations (click to explore the route)"><table><thead><tr><th>Destination</th><th>Flights</th><th>Delayed arrivals</th></tr></thead><tbody>
      {data.destinations.map(d => <tr className="click" key={d.dest} onClick={() => location.hash = `#/routes?o=${i.airport}&d=${d.dest}`}><td><b>{d.dest}</b> <small>{d.city}</small></td><td>{fmt(d.flights)}</td><td><Badge tone={delayTone(+d.delay_pct)}>{pct(d.delay_pct)}</Badge></td></tr>)}</tbody></table></Card>
  </>;
}
