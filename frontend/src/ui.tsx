import { ReactNode } from "react";
import { DAYS, hourLabel } from "./hooks";
import type { HeatCell } from "./api";

export const Card = ({ title, children, right, className = "" }: { title?: string; children: ReactNode; right?: ReactNode; className?: string }) =>
  <section className={"card " + className}>{(title || right) && <div className="card-h"><h3>{title}</h3>{right}</div>}{children}</section>;
export const PageHeader = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) =>
  <div className="page-h"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="actions">{children}</div></div>;
export const Skeleton = ({ h = 220 }: { h?: number }) => <div className="skeleton" style={{ height: h }} />;
export const ErrorBox = ({ msg }: { msg: string }) => <div className="card errbox">⚠ {msg}</div>;
export const Stat = ({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "good" | "bad" | "warn" }) =>
  <div className={"card stat " + (tone ?? "")}><span>{label}</span><b>{value}</b>{hint && <small>{hint}</small>}</div>;
export const Badge = ({ children, tone = "" }: { children: ReactNode; tone?: string }) => <span className={"badge " + tone}>{children}</span>;
export const delayTone = (p: number) => p >= 24 ? "bad" : p >= 18 ? "warn" : "good";

export function Gauge({ value }: { value: number }) { // value 0..1
  const a = Math.PI * (1 - Math.min(Math.max(value, 0), 1)), x = 100 + 80 * Math.cos(a), y = 100 - 80 * Math.sin(a);
  const col = value > .35 ? "var(--bad)" : value > .2 ? "var(--warn)" : "var(--good)";
  return <svg viewBox="0 0 200 120" className="gauge"><path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="var(--line)" strokeWidth="16" strokeLinecap="round" />
    <path d={`M20 100 A80 80 0 0 1 ${x} ${y}`} fill="none" stroke={col} strokeWidth="16" strokeLinecap="round" />
    <text x="100" y="92" textAnchor="middle" fontSize="30" fontWeight="800" fill="var(--tx)">{(value * 100).toFixed(0)}%</text>
    <text x="100" y="112" textAnchor="middle" fontSize="11" fill="var(--mu)">chance of ≥15 min delay</text></svg>;
}

export function Heatmap({ cells }: { cells: HeatCell[] }) {
  const ok = cells.filter(c => +c.flights >= 30); const map = new Map(ok.map(c => [`${c.dow}-${c.hour}`, c])); const vals = ok.map(c => +c.delay_pct);
  const lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 1;
  const bg = (v: number) => { const t = (v - lo) / Math.max(hi - lo, 1); return `hsl(${140 - 140 * t} 70% ${42 - 6 * t}%)`; };
  return <div className="heat"><div className="heat-grid">
    <span />{Array.from({ length: 24 }, (_, h) => <span key={h} className="heat-h">{h % 3 === 0 ? hourLabel(h) : ""}</span>)}
    {DAYS.map((d, i) => <><span key={d} className="heat-d">{d}</span>{Array.from({ length: 24 }, (_, h) => { const c = map.get(`${i + 1}-${h}`);
      return <span key={h} className="heat-c" style={{ background: c ? bg(+c.delay_pct) : "var(--line)" }} title={c ? `${d} ${hourLabel(h)} — ${c.delay_pct}% delayed (${c.flights} flights)` : "too few flights"} />; })}</>)}
  </div><div className="heat-legend"><span>{lo.toFixed(0)}%</span><i /><span>{hi.toFixed(0)}% delayed</span></div></div>;
}
