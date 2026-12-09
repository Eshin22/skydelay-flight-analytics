import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip, useMap } from "react-leaflet";
import { ArrowRight, ArrowLeftRight, Clock, Repeat, TrainFront } from "lucide-react";
import { Journey, Station, transit } from "../api";
import { useFetch } from "../hooks";
import { Card, ErrorBox, PageHeader, Stat } from "../ui";

function Fit({ pts }: { pts: [number, number][] }) { const m = useMap(); useEffect(() => { if (pts.length) m.fitBounds(pts, { padding: [40, 40] }); }, [pts, m]); return null; }

function StationInput({ label, value, onPick, day }: { label: string; value: Station | null; onPick: (s: Station) => void; day: string }) {
  const [q, setQ] = useState(""); const [opts, setOpts] = useState<Station[]>([]); const [open, setOpen] = useState(false);
  useEffect(() => { if (!open) return; const t = setTimeout(() => transit.stations(q, day).then(setOpts).catch(() => setOpts([])), 150); return () => clearTimeout(t); }, [q, open, day]);
  return <div className="field" style={{ position: "relative" }}><label>{label}</label>
    <input value={open ? q : value?.name ?? q} placeholder="Type a station…" onFocus={() => { setOpen(true); setQ(""); }} onChange={e => setQ(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
    {open && opts.length > 0 && <div className="card" style={{ position: "absolute", zIndex: 40, left: 0, right: 0, padding: 4, maxHeight: 240, overflow: "auto" }}>
      {opts.map(o => <div key={o.id} className="fl" onMouseDown={() => { onPick(o); setOpen(false); }}>{o.name}</div>)}</div>}</div>;
}

export default function JourneyPage() {
  const info = useFetch(transit.info); const [a, setA] = useState<Station | null>(null); const [b, setB] = useState<Station | null>(null);
  const [time, setTime] = useState("08:00"); const [day, setDay] = useState("weekday"); const [res, setRes] = useState<Journey | null>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const go = async () => { if (!a || !b) return; setBusy(true); setErr(""); try { setRes(await transit.journey(a.id, b.id, time, day)); } catch (e) { setRes(null); setErr((e as Error).message); } setBusy(false); };
  const pts = res?.legs.flatMap(l => l.path) ?? [];
  const swap = () => { setA(b); setB(a); setRes(null); };
  const now = () => { const d = new Date(); setTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`); };
  const example = async (x: string, y: string) => { const [p, q] = await Promise.all([transit.stations(x, day), transit.stations(y, day)]);
    if (!p[0] || !q[0]) return; setA(p[0]); setB(q[0]); setErr(""); try { setRes(await transit.journey(p[0].id, q[0].id, time, day)); } catch (e) { setErr((e as Error).message); } };
  return <>
    <PageHeader title="Journey Planner" sub={`Fastest route with transfers on the ${info.data?.network ?? "transit"} network (Connection Scan Algorithm over GTFS timetables).`} />
    {info.data && !info.data.available && <ErrorBox msg="No GTFS feed installed on the server." />}
    <Card className="mb"><div className="form" style={{ alignItems: "end" }}>
      <StationInput label="From" value={a} onPick={setA} day={day} /><StationInput label="To" value={b} onPick={setB} day={day} />
      <div className="field"><label>Depart at</label><input type="time" value={time} onChange={e => setTime(e.target.value)} /></div>
      <div className="field"><label>Service day</label><select value={day} onChange={e => setDay(e.target.value)}><option value="weekday">Weekday</option><option value="saturday">Saturday</option><option value="sunday">Sunday</option></select></div>
      <div style={{ display: "flex", gap: 8 }}><button className="btn ghost" title="Swap stations" onClick={swap}><ArrowLeftRight size={16} /></button><button className="btn ghost" title="Use current time" onClick={now}>Now</button>
        <button className="btn" style={{ flex: 1 }} disabled={!a || !b || busy} onClick={go}>{busy ? "Searching…" : "Find route"}</button></div></div>
      <div className="chips" style={{ marginTop: 12 }}><small>Try:</small>{[["Times Sq", "Coney Island"], ["Grand Central", "Flushing-Main"], ["Wall St", "Yankee Stadium"], ["Jamaica", "Bowling Green"]].map(([x, y]) => <span key={x + y} className="chip" onClick={() => example(x, y)}>{x} → {y}</span>)}</div></Card>
    {!res && !err && <Card><div className="insight"><div className="ic"><TrainFront size={20} /></div><div><b>Plan a trip</b>Choose a start and end station (or tap an example). Results show each leg, transfers and the route on the map.</div></div></Card>}
    {err && <ErrorBox msg={err} />}
    {res && <><div className="grid g3 mb"><Stat label="Travel time" value={`${res.minutes} min`} hint={`${res.depart} → ${res.arrive}`} /><Stat label="Transfers" value={res.transfers} /><Stat label="Legs" value={res.legs.length} /></div>
      <div className="sky"><Card title="Itinerary">{res.legs.map((l, i) => <div key={i} className="fl" style={{ cursor: "default" }}>
        <span style={{ background: l.color, color: "#fff", borderRadius: 99, minWidth: 30, height: 30, display: "grid", placeItems: "center", fontWeight: 800 }}>{l.route}</span>
        <div style={{ flex: 1 }}><b>{l.frm}</b> <ArrowRight size={13} style={{ verticalAlign: -2 }} /> <b>{l.to}</b><br /><small><Clock size={12} style={{ verticalAlign: -2 }} /> {l.dep} → {l.arr} · {l.stops} stops{i > 0 && <> · <Repeat size={12} style={{ verticalAlign: -2 }} /> transfer</>}</small></div></div>)}</Card>
        <Card><MapContainer center={[40.7, -74]} zoom={11} className="map" style={{ minHeight: 360, height: 420 }}><TileLayer attribution="© OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" className="dark-tiles" /><Fit pts={pts} />
          {res.legs.map((l, i) => <div key={i}>{l.path.length === 2 && <Polyline positions={l.path} pathOptions={{ color: l.color, weight: 6 }} />}
            {l.path[0] && <CircleMarker center={l.path[0]} radius={6} pathOptions={{ color: "#fff", fillColor: l.color, fillOpacity: 1 }}><Tooltip>{l.frm}</Tooltip></CircleMarker>}</div>)}
          {pts.length > 0 && <CircleMarker center={pts[pts.length - 1]} radius={6} pathOptions={{ color: "#fff", fillColor: "#ef4444", fillOpacity: 1 }}><Tooltip>{res.legs[res.legs.length - 1].to}</Tooltip></CircleMarker>}</MapContainer></Card></div></>}
  </>;
}
