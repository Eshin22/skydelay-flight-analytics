import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { spark } from "../api";
import { fmt, hourLabel, useFetch } from "../hooks";
import { AC, AC2, axis, BAD, GOOD, grid, PURPLE, tip, WARN } from "../chartkit";
import { Badge, Card, ErrorBox, PageHeader, Skeleton, Stat } from "../ui";

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ENGINE_COLOR: Record<string, string> = { "Spark (local[*])": WARN, pandas: PURPLE, PostgreSQL: AC2 };
const BUCKET_COLOR = [GOOD, GOOD, AC, WARN, BAD, BAD];

export default function SparkPage() {
  const { data: d, error, loading } = useFetch(spark.stats);
  if (error) return <ErrorBox msg={error} />; if (loading) return <Skeleton h={320} />;
  if (!d?.available) return <><PageHeader title="Spark Analytics" /><Card>No Spark statistics yet. Run <code>python src/spark_etl.py</code>, then <code>python src/spark_stats.py</code>.</Card></>;
  const m = d.meta, total = d.distribution.reduce((a, b) => a + b.flights, 0);
  const engines = Array.from(new Set(Object.values(d.benchmark).flatMap(o => Object.keys(o))));
  const bench = Object.entries(d.benchmark).map(([q, o]) => ({ query: q, ...Object.fromEntries(Object.entries(o).map(([e, v]) => [e, v.median_s])) }));
  return <>
    <PageHeader title="Spark Analytics" sub={`Apache Spark ${m.spark_version} · computed ${d.generated} from the Parquet data lake`}><Badge tone="good">{m.master}</Badge></PageHeader>

    <div className="grid g4 mb">
      <Stat label="Rows processed" value={fmt(m.rows)} hint={`${m.columns} columns`} />
      <Stat label="Parquet lake" value={`${m.parquet_mb} MB`} hint={`${m.parquet_files} files · ${m.compression} · by ${m.partitioned_by}`} />
      <Stat label="Parallelism" value={`${m.cores} cores`} hint={`driver ${m.driver_memory}`} />
      <Stat label="Fastest engine" value={fastest(d.benchmark)[0]} hint={`${fastest(d.benchmark)[1]}s total · median of 3 runs`} />
    </div>

    <div className="grid g2 mb">
      <Card title="Engine benchmark (seconds, lower is better)">
        <ResponsiveContainer width="100%" height={270}><BarChart data={bench}><CartesianGrid {...grid} /><XAxis dataKey="query" {...axis} /><YAxis {...axis} unit="s" /><Tooltip {...tip} /><Legend />
          {engines.map(e => <Bar key={e} dataKey={e} fill={ENGINE_COLOR[e] ?? AC} radius={[6, 6, 0, 0]} isAnimationActive={false} />)}</BarChart></ResponsiveContainer>
        <p className="mu" style={{ marginTop: 8 }}>Each engine goes from stored data to the answer on {fmt(m.rows)} rows, on one laptop. {m.postgres_benchmarked ? "PostgreSQL queries its indexed table. " : ""}Spark beats pandas, but at this size it only ties a well-indexed PostgreSQL. Spark's advantage is scaling out to data that no single machine can hold.</p>
      </Card>
      <Card title="Delay-time distribution">
        <ResponsiveContainer width="100%" height={270}><BarChart data={d.distribution} layout="vertical" margin={{ left: 30 }}><CartesianGrid {...grid} horizontal={false} vertical /><XAxis type="number" {...axis} tickFormatter={v => `${(v / 1e6).toFixed(1)}M`} /><YAxis type="category" dataKey="bucket" {...axis} width={130} /><Tooltip {...tip} formatter={(v: number) => [`${fmt(v)} (${(100 * v / total).toFixed(1)}%)`, "Flights"]} />
          <Bar dataKey="flights" radius={[0, 6, 6, 0]} isAnimationActive={false}>{d.distribution.map((_, i) => <Cell key={i} fill={BUCKET_COLOR[i]} />)}</Bar></BarChart></ResponsiveContainer>
      </Card>
    </div>

    <div className="grid g2 mb">
      <Card title="Flights per month (lake partitions)"><ResponsiveContainer width="100%" height={240}><BarChart data={d.monthly.map(r => ({ ...r, name: MONTHS[r.month] }))}><CartesianGrid {...grid} /><XAxis dataKey="name" {...axis} /><YAxis {...axis} tickFormatter={v => `${v / 1000}k`} /><Tooltip {...tip} formatter={(v: number) => fmt(v)} /><Bar dataKey="flights" fill={AC} radius={[6, 6, 0, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer></Card>
      <Card title="Delay rate by scheduled departure hour"><ResponsiveContainer width="100%" height={240}><LineChart data={d.hourly}><CartesianGrid {...grid} /><XAxis dataKey="hour" {...axis} tickFormatter={hourLabel} /><YAxis {...axis} unit="%" /><Tooltip {...tip} formatter={(v: number) => `${v}%`} labelFormatter={hourLabel} /><Line dataKey="delay_pct" stroke={BAD} strokeWidth={2.5} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></Card>
    </div>

    <div className="grid g2">
      <Card title="Airlines (Spark aggregation)"><table><thead><tr><th>Airline</th><th>Flights</th><th>Delayed</th><th>Avg dep delay</th></tr></thead><tbody>
        {d.carriers.map(c => <tr key={c.carrier}><td><b>{c.carrier}</b></td><td>{fmt(c.flights)}</td><td><Badge tone={c.delay_pct >= 24 ? "bad" : c.delay_pct >= 18 ? "warn" : "good"}>{c.delay_pct}%</Badge></td><td>{c.avg_dep_delay} min</td></tr>)}</tbody></table></Card>
      <Card title="Busiest origin airports"><ResponsiveContainer width="100%" height={380}><BarChart data={d.origins} layout="vertical"><CartesianGrid {...grid} horizontal={false} vertical /><XAxis type="number" {...axis} tickFormatter={v => `${v / 1000}k`} /><YAxis type="category" dataKey="origin" {...axis} width={44} /><Tooltip {...tip} formatter={(v: number) => fmt(v)} /><Bar dataKey="flights" fill={AC2} radius={[0, 6, 6, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer></Card>
    </div>
  </>;
}

function fastest(b: Record<string, Record<string, { median_s: number }>>) {
  const t: Record<string, number> = {};
  Object.values(b).forEach(o => Object.entries(o).forEach(([e, v]) => { t[e] = (t[e] ?? 0) + v.median_s; }));
  const [name, s] = Object.entries(t).sort((a, c) => a[1] - c[1])[0]; return [name.split(" ")[0], s.toFixed(2)] as const;
}
