import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, CircleMarker, useMap } from "react-leaflet";
import L from "leaflet";
import { Crosshair, Search } from "lucide-react";
import { api, LiveFlight } from "../api";
import { Badge, Card, PageHeader, Stat } from "../ui";

const CITIES: Record<string, [number, number]> = { "New York": [40.64, -73.78], "Los Angeles": [33.94, -118.41], Chicago: [41.97, -87.9], Atlanta: [33.64, -84.43], Dallas: [32.9, -97.04], Miami: [25.79, -80.29], London: [51.47, -0.45], Dubai: [25.25, 55.36], Colombo: [6.93, 79.88] };
const color = (a: number) => a > 9000 ? "#a78bfa" : a > 6000 ? "#38bdf8" : a > 3000 ? "#22c55e" : a > 1000 ? "#f59e0b" : "#ef4444";
const ft = (m: number) => Math.round(m * 3.281).toLocaleString();
const icon = (f: LiveFlight, sel: boolean) => L.divIcon({ className: "", iconSize: [28, 28], html: `<div class="plane" style="transform:rotate(${(f.heading ?? 0) - 45}deg) scale(${sel ? 1.5 : 1});color:${sel ? "#fff" : color(f.alt_m)}">✈</div>` });
function View({ pos }: { pos: [number, number] }) { const m = useMap(); useEffect(() => { m.setView(pos, 9); }, [pos, m]); return null; }
function Fly({ f }: { f: LiveFlight | null }) { const m = useMap(); useEffect(() => { if (f) m.flyTo([f.lat, f.lon], Math.max(m.getZoom(), 10)); }, [f, m]); return null; }

function Radar({ flights, radius, sel }: { flights: LiveFlight[]; radius: number; sel?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext("2d")!, R = 138, c = 150, cs = getComputedStyle(document.documentElement), line = cs.getPropertyValue("--line"), mu = cs.getPropertyValue("--mu"), tx = cs.getPropertyValue("--tx");
    g.clearRect(0, 0, 300, 300); g.strokeStyle = line; g.fillStyle = mu; g.font = "11px system-ui"; g.lineWidth = 1.2;
    [1, .66, .33].forEach(k => { g.beginPath(); g.arc(c, c, R * k, 0, 7); g.stroke(); }); g.beginPath(); g.moveTo(c, c - R); g.lineTo(c, c + R); g.moveTo(c - R, c); g.lineTo(c + R, c); g.stroke();
    g.fillText("N", c - 4, c - R - 3); g.fillText("S", c - 4, c + R + 12); g.fillText("E", c + R + 3, c + 4); g.fillText("W", c - R - 13, c + 4); g.fillText(`${radius} km`, c + 4, c - R + 13);
    g.fillStyle = tx; g.beginPath(); g.arc(c, c, 4, 0, 7); g.fill();
    flights.forEach(f => { const r = R * f.dist_km / radius, a = f.bearing * Math.PI / 180; g.save(); g.translate(c + r * Math.sin(a), c - r * Math.cos(a)); g.rotate((f.heading ?? 0) * Math.PI / 180);
      const s = f.icao24 === sel ? 1.6 : 1; g.scale(s, s); g.fillStyle = f.icao24 === sel ? tx : color(f.alt_m); g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath(); g.fill(); g.restore(); });
  }, [flights, radius, sel]);
  return <canvas ref={ref} width={300} height={300} className="radar" />;
}

export default function LiveSky() {
  const [pos, setPos] = useState<[number, number] | null>(CITIES["New York"]); const [radius, setRadius] = useState(80); const [all, setAll] = useState<LiveFlight[]>([]); const [status, setStatus] = useState("");
  const [sel, setSel] = useState<LiveFlight | null>(null); const [q, setQ] = useState(""); const [minAlt, setMinAlt] = useState(0); const [toward, setToward] = useState(false);
  const load = useCallback(async () => { if (!pos) return; setStatus("Updating…"); try { const d = await api.live(pos[0], pos[1], radius); setAll(d.flights); setStatus(`Updated ${new Date(d.updated * 1000).toLocaleTimeString()}`); } catch (e) { setStatus((e as Error).message); } }, [pos, radius]);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  const flights = useMemo(() => all.filter(f => f.alt_m * 3.281 >= minAlt && (!toward || f.approaching) && (f.callsign + (f.airline ?? "") + f.country).toLowerCase().includes(q.toLowerCase())), [all, minAlt, toward, q]);
  const selNow = sel ? all.find(f => f.icao24 === sel.icao24) ?? sel : null;
  const locate = () => navigator.geolocation?.getCurrentPosition(p => setPos([p.coords.latitude, p.coords.longitude]), () => setStatus("Location denied — pick a city"), { timeout: 10000 });
  const avgAlt = flights.length ? Math.round(flights.reduce((t, f) => t + f.alt_m, 0) / flights.length * 3.281) : 0; const nearest = flights[0];
  return <>
    <PageHeader title="Live Sky" sub="Real aircraft currently flying around you (OpenSky Network, refreshes every 20 s).">
      <button className="btn" onClick={locate}><Crosshair size={15} style={{ verticalAlign: -3 }} /> Use my location</button>
      <select value="" onChange={e => e.target.value && setPos(CITIES[e.target.value])}><option value="">Pick a city…</option>{Object.keys(CITIES).map(c => <option key={c}>{c}</option>)}</select>
      <select value={radius} onChange={e => setRadius(+e.target.value)}>{[40, 80, 150].map(r => <option key={r} value={r}>{r} km radius</option>)}</select></PageHeader>
    <div className="grid g4 mb"><Stat label="Aircraft in view" value={flights.length} hint={status || "Choose a location"} /><Stat label="Nearest" value={nearest ? `${nearest.dist_km} km` : "—"} hint={nearest?.callsign} /><Stat label="Average altitude" value={`${avgAlt.toLocaleString()} ft`} /><Stat label="Heading toward you" value={flights.filter(f => f.approaching).length} /></div>
    <div className="sky">
      <Card><MapContainer center={[39, -98]} zoom={4} className="map"><TileLayer attribution="© OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" className="dark-tiles" />
        {pos && <><View pos={pos} /><CircleMarker center={pos} radius={8} pathOptions={{ color: "#fff", fillColor: "#6366f1", fillOpacity: 1, weight: 3 }}><Popup>You are here</Popup></CircleMarker><Circle center={pos} radius={radius * 1000} pathOptions={{ color: "#6366f1", weight: 1, fillOpacity: .05 }} /></>}
        <Fly f={sel} />{flights.map(f => <Marker key={f.icao24} position={[f.lat, f.lon]} icon={icon(f, f.icao24 === selNow?.icao24)} eventHandlers={{ click: () => setSel(f) }}><Popup>{f.callsign}</Popup></Marker>)}</MapContainer>
        <div className="chips" style={{ marginTop: 10 }}>{[["< 1,000 ft", "#ef4444"], ["1–3k", "#f59e0b"], ["3–6k m", "#22c55e"], ["6–9k m", "#38bdf8"], ["> 9k m", "#a78bfa"]].map(([l, c]) => <span key={l} className="chip" style={{ borderColor: c }}>● {l}</span>)}</div></Card>
      <div className="grid" style={{ alignContent: "start" }}>
        <Card title="Radar"><Radar flights={flights} radius={radius} sel={selNow?.icao24} /></Card>
        {selNow && <Card title={`Flight ${selNow.callsign}`}><b>{selNow.airline ?? selNow.country}</b>
          <table><tbody><tr><td>Altitude</td><td>{ft(selNow.alt_m)} ft</td></tr><tr><td>Speed</td><td>{selNow.speed_kmh ?? "?"} km/h</td></tr><tr><td>Heading</td><td>{selNow.heading ?? "?"}°</td></tr><tr><td>From you</td><td>{selNow.dist_km} km {selNow.direction}</td></tr><tr><td>Elevation</td><td>{selNow.elevation_deg}° above horizon</td></tr>
            {selNow.delay_pct != null && <tr><td>{selNow.airline} delay rate</td><td><Badge tone={selNow.delay_pct > 22 ? "bad" : "warn"}>{selNow.delay_pct}%</Badge></td></tr>}</tbody></table></Card>}
      </div></div>
    <Card title={`Aircraft near you (${flights.length})`} right={<div className="actions">
      <div className="search" style={{ cursor: "text", maxWidth: 220 }}><Search size={14} /><input style={{ border: 0, background: "transparent", padding: 0, width: "100%" }} placeholder="Callsign, airline…" value={q} onChange={e => setQ(e.target.value)} /></div>
      <select value={minAlt} onChange={e => setMinAlt(+e.target.value)}><option value={0}>Any altitude</option><option value={10000}>Above 10,000 ft</option><option value={30000}>Above 30,000 ft</option></select>
      <span className={"chip" + (toward ? " on" : "")} onClick={() => setToward(!toward)}>Toward me</span></div>}>
      <div style={{ marginTop: 14 }} className="list">{!pos ? <p className="mu" style={{ padding: 8 }}>Use your location or pick a city to begin.</p> : flights.length === 0 ? <p className="mu" style={{ padding: 8 }}>No aircraft match.</p> :
        flights.slice(0, 40).map(f => <div key={f.icao24} className={"fl" + (f.icao24 === selNow?.icao24 ? " sel" : "")} onClick={() => setSel(f)}>
          <span className="arrow" style={{ transform: `rotate(${f.bearing}deg)`, color: color(f.alt_m) }}>↑</span><div style={{ flex: 1 }}><b>{f.callsign}</b> <small>{f.airline ?? f.country}</small><br /><small>{f.dist_km} km {f.direction} · {ft(f.alt_m)} ft · {f.elevation_deg}° up</small></div>
          {f.delay_pct != null && <small>{f.delay_pct}% late</small>}<Badge tone={f.approaching ? "good" : ""}>{f.approaching ? "toward you" : "leaving"}</Badge></div>)}</div></Card>
  </>;
}
