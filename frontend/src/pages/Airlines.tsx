import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowLeft, Search } from "lucide-react";
import { api, api2, CarrierX } from "../api";
import { fmt, hourLabel, pct, useFetch } from "../hooks";
import { Badge, Card, delayTone, ErrorBox, Heatmap, PageHeader, Skeleton, Stat } from "../ui";
import { AC, AC2, BAD, GOOD, PURPLE, WARN, axis, grid, tip } from "../chartkit";

export function Airlines() {
  const { data, error } = useFetch(() => api.carriers() as Promise<CarrierX[]>); const nav = useNavigate();
  const [q, setQ] = useState(""); const [sort, setSort] = useState<"flights" | "delay_pct" | "cancel_pct">("flights"); const [cmp, setCmp] = useState<string[]>([]);
  const rows = useMemo(() => (data ?? []).filter(c => (c.name + c.carrier).toLowerCase().includes(q.toLowerCase())).sort((a, b) => +b[sort] - +a[sort]), [data, q, sort]);
  const max = Math.max(...(data ?? []).map(c => +c.flights), 1); const A = data?.find(c => c.carrier === cmp[0]), B = data?.find(c => c.carrier === cmp[1]);
  if (error) return <ErrorBox msg={error} />;
  const toggle = (c: string) => setCmp(p => p.includes(c) ? p.filter(x => x !== c) : [...p.slice(-1), c]);
  return <>
    <PageHeader title="Airlines" sub="Compare punctuality, cancellations and volume. Tick two airlines to compare side by side.">
      <div className="search" style={{ cursor: "text" }}><Search size={15} /><input style={{ border: 0, background: "transparent", padding: 0 }} placeholder="Filter airlines…" value={q} onChange={e => setQ(e.target.value)} /></div>
      <select value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="flights">Sort: volume</option><option value="delay_pct">Sort: most delayed</option><option value="cancel_pct">Sort: most cancelled</option></select></PageHeader>
    {A && B && <div className="grid g2 mb">{[A, B].map(x => <Card key={x.carrier} title={x.name}><div className="grid g3"><Stat label="Delayed" value={pct(x.delay_pct)} tone={delayTone(+x.delay_pct)} /><Stat label="Avg arrival" value={`${x.avg_arr_delay} min`} /><Stat label="Cancelled" value={pct(x.cancel_pct)} /></div></Card>)}</div>}
    <Card>{!data ? <Skeleton h={400} /> : <table><thead><tr><th /><th>Airline</th><th>Flights</th><th>Delayed ≥15 min</th><th>Avg arrival delay</th><th>Cancelled</th></tr></thead><tbody>
      {rows.map(c => <tr className="click" key={c.carrier} onClick={() => nav(`/airlines/${c.carrier}`)}>
        <td onClick={e => e.stopPropagation()}><input type="checkbox" checked={cmp.includes(c.carrier)} onChange={() => toggle(c.carrier)} /></td>
        <td><b>{c.name}</b> <small>{c.carrier}</small></td><td><div className="bar-cell"><i style={{ width: 90 * +c.flights / max }} />{fmt(c.flights)}</div></td>
        <td><Badge tone={delayTone(+c.delay_pct)}>{pct(c.delay_pct)}</Badge></td><td>{c.avg_arr_delay} min</td><td>{pct(c.cancel_pct)}</td></tr>)}</tbody></table>}</Card>
  </>;
}

export function AirlineDetailPage() {
  const { code = "" } = useParams(); const { data, error } = useFetch(() => api2.airline(code), [code]); const hm = useFetch(() => api2.heatmap(code), [code]);
  if (error) return <ErrorBox msg={error} />; if (!data) return <Skeleton h={500} />;
  const i = data.info, c = data.causes[0];
  const pie = c ? [["Carrier", +c.carrier_min, AC], ["Weather", +c.weather_min, GOOD], ["NAS", +c.nas_min, WARN], ["Security", +c.security_min, BAD], ["Late aircraft", +c.late_aircraft_min, PURPLE]] as const : [];
  return <>
    <Link to="/airlines" className="mu"><ArrowLeft size={14} style={{ verticalAlign: -2 }} /> All airlines</Link>
    <PageHeader title={i.name} sub={`Carrier code ${i.carrier} · ${fmt(i.flights)} flights`} />
    <div className="grid g4 mb"><Stat label="Delayed ≥15 min" value={pct(i.delay_pct)} tone={delayTone(+i.delay_pct)} /><Stat label="Avg arrival delay" value={`${i.avg_arr_delay} min`} /><Stat label="Cancelled" value={pct(i.cancel_pct)} /><Stat label="Flights" value={fmt(i.flights)} /></div>
    <Card title="Weekday × hour delay pattern" className="mb">{hm.data ? <Heatmap cells={hm.data} /> : <Skeleton h={230} />}</Card>
    <div className="grid g2 mb">
      <Card title="Delay by departure hour"><ResponsiveContainer height={250}><BarChart data={data.hourly}><CartesianGrid {...grid} /><XAxis dataKey="hour" tickFormatter={hourLabel} {...axis} /><YAxis unit="%" {...axis} /><Tooltip {...tip} formatter={(v) => `${v}%`} labelFormatter={l => hourLabel(+l)} /><Bar isAnimationActive={false} dataKey="delay_pct" fill={AC} radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></Card>
      <Card title="Monthly trend"><ResponsiveContainer height={250}><LineChart data={data.monthly}><CartesianGrid {...grid} /><XAxis dataKey="month" {...axis} /><YAxis unit="%" {...axis} /><Tooltip {...tip} formatter={(v) => `${v}%`} /><Line isAnimationActive={false} dataKey="delay_pct" stroke={AC2} strokeWidth={2.5} dot /></LineChart></ResponsiveContainer></Card></div>
    <div className="grid g2">
      <Card title="Busiest airports for this airline"><table><thead><tr><th>Airport</th><th>Flights</th><th>Delayed</th></tr></thead><tbody>{data.airports.map(a => <tr className="click" key={a.airport} onClick={() => location.hash = `#/airports/${a.airport}`}><td><b>{a.airport}</b></td><td>{fmt(a.flights)}</td><td><Badge tone={delayTone(+a.delay_pct)}>{pct(a.delay_pct)}</Badge></td></tr>)}</tbody></table></Card>
      <Card title="Delay causes"><ResponsiveContainer height={250}><PieChart><Pie isAnimationActive={false} data={pie.map(([name, value]) => ({ name, value }))} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} stroke="none">{pie.map(([n, , col]) => <Cell key={n} fill={col} />)}</Pie><Tooltip {...tip} formatter={(v) => `${fmt(Math.round(+v / 60))} hours`} /></PieChart></ResponsiveContainer>
        <div className="chips" style={{ justifyContent: "center" }}>{pie.map(([n, , col]) => <span key={n} className="chip" style={{ borderColor: col }}>{n}</span>)}</div></Card></div>
  </>;
}
