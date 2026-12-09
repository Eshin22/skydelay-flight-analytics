import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { lk } from "../api";
import { useFetch } from "../hooks";
import { Badge, Card, ErrorBox, PageHeader, Skeleton, Stat } from "../ui";

export default function LkTrains() {
  const { data, error, loading } = useFetch(lk.trains); const [sel, setSel] = useState(""); const [q, setQ] = useState("");
  if (error) return <ErrorBox msg={error} />; if (loading) return <Skeleton h={300} />;
  if (!data?.available) return <><PageHeader title="Sri Lanka Trains" /><Card>No schedule data installed. Run <code>python src/fetch_lk_trains.py</code> to fetch it locally.</Card></>;
  const names = Object.keys(data.routes).sort(); const name = sel || names[0]; const r = data.routes[name];
  const fastest = [...r.trains].sort((a, b) => mins(a.duration) - mins(b.duration))[0];
  const rows = r.trains.filter(t => (t.number + t.ends_at + t.type).toLowerCase().includes(q.toLowerCase()));
  return <>
    <PageHeader title="Sri Lanka Trains" sub={`Direct services on popular routes · schedule fetched ${data.fetched}`}>
      <select value={name} onChange={e => setSel(e.target.value)}>{names.map(n => <option key={n}>{n}</option>)}</select>
      <input placeholder="Filter train / type…" value={q} onChange={e => setQ(e.target.value)} /></PageHeader>
    <div className="grid g4 mb"><Stat label="Direct trains" value={r.trains.length} /><Stat label="Fastest" value={fastest.duration} hint={`Train ${fastest.number}`} />
      <Stat label="Distance" value={r.km ? `${r.km} km` : "—"} />{Object.entries(r.fares).slice(0, 1).map(([c, f]) => <Stat key={c} label={`${c} class fare`} value={`Rs. ${f}`} />)}</div>
    <Card title={name}><table><thead><tr><th>Departs</th><th>Arrives</th><th>Duration</th><th>Train</th><th>Type</th><th>Ends at</th></tr></thead><tbody>
      {rows.map(t => <tr key={t.number + t.dep}><td><b>{t.dep}</b></td><td>{t.arr}</td><td>{t.duration}</td><td>{t.number}</td><td><Badge tone={t.type.startsWith("Express") ? "good" : ""}>{t.type}</Badge></td><td>{t.ends_at}</td></tr>)}</tbody></table></Card>
    <p className="mu" style={{ marginTop: 16 }}>Schedule data courtesy of <a href={r.source} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>trainschedule.lk <ExternalLink size={12} /></a>. Shown for personal, non-commercial demonstration; always check the source or Sri Lanka Railways for current times.</p>
  </>;
}
const mins = (d: string) => (+(d.match(/(\d+)h/)?.[1] ?? 0)) * 60 + +(d.match(/(\d+)m/)?.[1] ?? 0);
