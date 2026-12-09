import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { Clock, Radar, TrendingDown, TrendingUp } from "lucide-react";
import { api, api2, Causes } from "../api";
import { DAYS, fmt, hourLabel, pct, useFetch } from "../hooks";
import { Card, ErrorBox, Heatmap, PageHeader, Skeleton, Stat } from "../ui";
import { AC, AC2, BAD, GOOD, PURPLE, WARN, axis, grid, tip } from "../chartkit";

export default function Overview() {
  const s = useFetch(api.summary); const h = useFetch(api.hourly); const d = useFetch(api.daily); const c = useFetch(api.carriers);
  const z = useFetch(api.causes); const hm = useFetch(() => api2.heatmap());
  if (s.error) return <ErrorBox msg={`Backend: ${s.error}`} />;
  const sorted = [...(c.data ?? [])].sort((a, b) => +a.delay_pct - +b.delay_pct);
  const best = sorted[0], worst = sorted[sorted.length - 1];
  const hrs = [...(h.data ?? [])].filter(x => +x.flights > 5000).sort((a, b) => +a.delay_pct - +b.delay_pct);
  const cells = [...(hm.data ?? [])].filter(x => +x.flights > 500);
  const worstSlot = [...cells].sort((a, b) => +b.delay_pct - +a.delay_pct)[0];
  const sum = (k: keyof Causes) => (z.data ?? []).reduce((t, x) => t + (+x[k] || 0), 0);
  const pie = [["Carrier", "carrier_min", AC], ["Weather", "weather_min", GOOD], ["Air traffic (NAS)", "nas_min", WARN], ["Security", "security_min", BAD], ["Late aircraft", "late_aircraft_min", PURPLE]] as const;
  return <>
    <div className="card hero mb"><div><h2>Why are flights late — and can we predict it?</h2>
      <p>Analysis of {s.data ? fmt(s.data.flights) : "millions of"} US flights, with a machine-learning delay predictor and live aircraft around you.</p></div>
      <div className="actions"><Link to="/predict"><button className="btn">Predict my flight</button></Link><Link to="/live"><button className="btn">See live sky</button></Link></div></div>
    <PageHeader title="Overview" sub={s.data ? `${s.data.from_date} → ${s.data.to_date} · US DOT On-Time Performance` : "Loading…"} />
    <div className="grid g4 mb">{s.data ? <>
      <Stat label="Flights analysed" value={fmt(s.data.flights)} hint={`${s.data.airports} airports`} />
      <Stat label="Delayed ≥ 15 min" value={pct(s.data.delay_pct)} tone="warn" hint="of completed flights" />
      <Stat label="Cancelled" value={pct(s.data.cancel_pct)} tone="bad" />
      <Stat label="Airlines" value={s.data.carriers} hint="reporting carriers" /></> : [0, 1, 2, 3].map(i => <Skeleton key={i} h={100} />)}</div>
    <div className="grid g3 mb">
      <Card><div className="insight"><div className="ic"><TrendingUp size={20} /></div><div><b>Most punctual airline</b>{best ? `${best.name} — ${pct(best.delay_pct)} delayed` : "…"}</div></div></Card>
      <Card><div className="insight"><div className="ic"><TrendingDown size={20} /></div><div><b>Least punctual airline</b>{worst ? `${worst.name} — ${pct(worst.delay_pct)} delayed` : "…"}</div></div></Card>
      <Card><div className="insight"><div className="ic"><Clock size={20} /></div><div><b>Best time to depart</b>{hrs[0] ? `${hourLabel(+hrs[0].hour)} (${pct(hrs[0].delay_pct)} delayed)` : "…"}
        {worstSlot && <><br /><small>Worst slot: {DAYS[worstSlot.dow - 1]} {hourLabel(+worstSlot.hour)} ({pct(worstSlot.delay_pct)})</small></>}</div></div></Card>
    </div>
    <Card title="When do delays happen? (weekday × departure hour)" className="mb">{hm.data ? <Heatmap cells={hm.data} /> : <Skeleton h={230} />}</Card>
    <div className="grid g2 mb">
      <Card title="Delay rate by departure hour">{h.data ? <ResponsiveContainer height={260}><BarChart data={h.data}><CartesianGrid {...grid} /><XAxis dataKey="hour" tickFormatter={hourLabel} {...axis} /><YAxis unit="%" {...axis} /><Tooltip {...tip} formatter={(v) => `${v}%`} labelFormatter={l => hourLabel(+l)} />
        <Bar isAnimationActive={false} dataKey="delay_pct" name="Delayed" radius={[5, 5, 0, 0]}>{h.data.map((x, i) => <Cell key={i} fill={+x.delay_pct > 22 ? BAD : +x.delay_pct > 16 ? WARN : AC} />)}</Bar></BarChart></ResponsiveContainer> : <Skeleton />}</Card>
      <Card title="Daily delay trend">{d.data ? <ResponsiveContainer height={260}><LineChart data={d.data}><CartesianGrid {...grid} /><XAxis dataKey="flight_date" tickFormatter={v => String(v).slice(5)} minTickGap={36} {...axis} /><YAxis unit="%" {...axis} /><Tooltip {...tip} formatter={(v) => `${v}%`} />
        <Line isAnimationActive={false} dataKey="delay_pct" name="Delayed" stroke={AC2} dot={false} strokeWidth={2.2} /></LineChart></ResponsiveContainer> : <Skeleton />}</Card>
    </div>
    <div className="grid g2">
      <Card title="Airline punctuality ranking (click to explore)">{c.data ? <table><thead><tr><th>Airline</th><th>Flights</th><th>Delayed</th></tr></thead><tbody>
        {sorted.slice(0, 8).map(x => <tr className="click" key={x.carrier} onClick={() => location.hash = `#/airlines/${x.carrier}`}><td><b>{x.name}</b> <small>{x.carrier}</small></td><td>{fmt(x.flights)}</td><td>{pct(x.delay_pct)}</td></tr>)}</tbody></table> : <Skeleton />}</Card>
      <Card title="What causes delay minutes?">{z.data ? <ResponsiveContainer height={260}><PieChart><Pie isAnimationActive={false} data={pie.map(([name, k, color]) => ({ name, value: sum(k), color }))} dataKey="value" nameKey="name" innerRadius={60} outerRadius={95} paddingAngle={2} stroke="none">
        {pie.map(([n, , color]) => <Cell key={n} fill={color} />)}</Pie><Tooltip {...tip} formatter={(v) => `${fmt(Math.round(+v / 60))} hours`} /><Legend /></PieChart></ResponsiveContainer> : <Skeleton />}</Card>
    </div>
    <p className="mu" style={{ marginTop: 20 }}><Radar size={14} style={{ verticalAlign: -2 }} /> Tip: press <b>Ctrl+K</b> to jump to any airline or airport.</p>
  </>;
}
