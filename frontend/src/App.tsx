import { useEffect, useMemo, useState } from "react";
import { NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Activity, Building2, Cpu, Flame, Home, Moon, Plane, Radar, Route as RouteIcon, Search, Sun, Train, TrainFront, Workflow } from "lucide-react";
import { api, api2 } from "./api";
import { useFetch } from "./hooks";
import Overview from "./pages/Overview";
import LiveSky from "./pages/LiveSky";
import { Airlines, AirlineDetailPage } from "./pages/Airlines";
import { Airports, AirportDetailPage } from "./pages/Airports";
import Routes_ from "./pages/Routes";
import Predictor from "./pages/Predictor";
import Pipeline from "./pages/Pipeline";
import JourneyPage from "./pages/Journey";
import LkTrains from "./pages/LkTrains";
import SparkPage from "./pages/Spark";

const NAV = [
  { to: "/", label: "Overview", icon: Home }, { to: "/live", label: "Live Sky", icon: Radar },
  { to: "/airlines", label: "Airlines", icon: Plane }, { to: "/airports", label: "Airports", icon: Building2 },
  { to: "/routes", label: "Route Explorer", icon: RouteIcon }, { to: "/predict", label: "Delay Predictor", icon: Cpu }, { to: "/journey", label: "Journey Planner", icon: TrainFront }, { to: "/lk-trains", label: "Sri Lanka Trains", icon: Train }, { to: "/spark", label: "Spark Analytics", icon: Flame },
  { to: "/pipeline", label: "Data Pipeline", icon: Workflow },
];

function Palette({ onClose }: { onClose: () => void }) {
  const nav = useNavigate(); const [q, setQ] = useState(""); const [sel, setSel] = useState(0);
  const al = useFetch(() => api.carriers()); const ap = useFetch(() => api2.airportList());
  const items = useMemo(() => {
    const all = [
      ...NAV.map(n => ({ label: n.label, sub: "Page", to: n.to })),
      ...(al.data ?? []).map(c => ({ label: `${c.name} (${c.carrier})`, sub: "Airline", to: `/airlines/${c.carrier}` })),
      ...(ap.data ?? []).slice(0, 150).map(a => ({ label: `${a.airport} — ${a.city}`, sub: "Airport", to: `/airports/${a.airport}` })),
    ]; const s = q.toLowerCase(); return all.filter(i => i.label.toLowerCase().includes(s)).slice(0, 30);
  }, [q, al.data, ap.data]);
  const go = (to: string) => { nav(to); onClose(); };
  return <div className="palette-bg" onClick={onClose}><div className="palette" onClick={e => e.stopPropagation()}>
    <input autoFocus placeholder="Search airlines, airports, pages…" value={q} onChange={e => { setQ(e.target.value); setSel(0); }}
      onKeyDown={e => { if (e.key === "Escape") onClose(); if (e.key === "ArrowDown") setSel(s => Math.min(s + 1, items.length - 1)); if (e.key === "ArrowUp") setSel(s => Math.max(s - 1, 0)); if (e.key === "Enter" && items[sel]) go(items[sel].to); }} />
    <div className="res">{items.map((i, n) => <div key={i.to} className={"it" + (n === sel ? " on" : "")} onMouseEnter={() => setSel(n)} onClick={() => go(i.to)}>
      <b>{i.label}</b><small style={{ marginLeft: "auto" }}>{i.sub}</small></div>)}{!items.length && <div className="it mu">No results</div>}</div></div></div>;
}

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") ?? "light"); const [pal, setPal] = useState(false);
  const loc = useLocation(); const health = useFetch(() => fetch("/api/health").then(r => r.json()) as Promise<{ cache: string }>);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("theme", theme); }, [theme]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPal(true); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand"><div className="logo"><Plane size={18} /></div>SkyDelay</div>
        {NAV.map(n => <NavLink key={n.to} to={n.to} end={n.to === "/"} className={({ isActive }) => "nav" + (isActive ? " active" : "")}><n.icon size={18} />{n.label}</NavLink>)}
        <div className="foot"><Activity size={13} style={{ verticalAlign: -2 }} /> Cache: {health.data?.cache ?? "…"}<br />US DOT BTS · OpenSky</div>
      </aside>
      <div className="content">
        <div className="topbar">
          <div className="search" onClick={() => setPal(true)}><Search size={16} />Search airlines, airports…<kbd>Ctrl K</kbd></div>
          <div className="live-dot"><i />Live data</div>
          <button className="icon-btn" title="Toggle theme" onClick={() => setTheme(t => t === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={17} /> : <Sun size={17} />}</button>
        </div>
        <main className="page"><Routes>
          <Route path="/" element={<Overview />} /><Route path="/live" element={<LiveSky />} />
          <Route path="/airlines" element={<Airlines />} /><Route path="/airlines/:code" element={<AirlineDetailPage />} />
          <Route path="/airports" element={<Airports />} /><Route path="/airports/:code" element={<AirportDetailPage />} />
          <Route path="/routes" element={<Routes_ />} /><Route path="/predict" element={<Predictor />} /><Route path="/journey" element={<JourneyPage />} /><Route path="/lk-trains" element={<LkTrains />} /><Route path="/spark" element={<SparkPage />} /><Route path="/pipeline" element={<Pipeline />} />
        </Routes></main>
      </div>
      {pal && <Palette onClose={() => setPal(false)} />}
    </div>
  );
}
