import { useState } from "react";
import { onTimePct, type Stats } from "market-sim";
import { clock } from "../market/types";

export type Line = { name: string; points: Stats[]; color: string; quiet?: boolean };
const W = 420, L = 34, R = 8, T = 10, B = 22;

/** On time percent through the evening. One axis, one unit. */
export function Curve({ lines: given, from, until, small }: { lines: Line[]; from: number; until: number; small?: boolean }) {
  const [hover, setHover] = useState<number | null>(null), H = small ? 96 : 132;
  const lines = given.map((l) => ({ ...l, points: l.points.filter((p) => p.minute >= from && p.minute <= until) }));
  const all = lines.flatMap((l) => l.points.map(onTimePct)), low = Math.max(0, Math.floor((Math.min(90, ...all) - 5) / 10) * 10);
  const x = (m: number) => L + ((m - from) / Math.max(1, until - from)) * (W - L - R), y = (p: number) => T + ((100 - p) / (100 - low)) * (H - T - B);
  const near = (l: Line, m: number) => l.points.reduce<Stats | null>((a, p) => (!a || Math.abs(p.minute - m) < Math.abs(a.minute - m) ? p : a), null);
  return (
    <figure className="curve">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Orders on time through the evening. ${lines.map((l) => `${l.name}: ${l.points.length ? Math.round(onTimePct(l.points[l.points.length - 1]!)) : 0} percent`).join(". ")}`}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), m = from + (((e.clientX - r.left) / r.width) * W - L) / (W - L - R) * (until - from); setHover(Math.min(until, Math.max(from, m))); }} onPointerLeave={() => setHover(null)}>
        {[low, Math.round((low + 100) / 2), 100].map((p) => <g key={p}><line x1={L} x2={W - R} y1={y(p)} y2={y(p)} className="grid" /><text x={L - 6} y={y(p) + 4} textAnchor="end">{p}%</text></g>)}
        <text x={L} y={H - 5}>{clock(from)}</text><text x={W - R} y={H - 5} textAnchor="end">{clock(until)}</text>
        {lines.map((l) => l.points.length > 1 && <polyline key={l.name} points={l.points.map((p) => `${x(p.minute)},${y(onTimePct(p))}`).join(" ")} fill="none" stroke={l.color} strokeWidth={l.quiet ? 1.6 : 2.6} strokeDasharray={l.quiet ? "5 4" : undefined} strokeLinejoin="round" strokeLinecap="round" />)}
        {hover !== null && <><line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="cross" />{lines.map((l) => { const p = near(l, hover); return p && <circle key={l.name} cx={x(p.minute)} cy={y(onTimePct(p))} r="4" fill={l.color} className="dot" />; })}</>}
      </svg>
      <figcaption>{lines.map((l) => { const p = hover === null ? l.points[l.points.length - 1] : near(l, hover); return <span key={l.name}><i style={{ background: l.color }} className={l.quiet ? "quiet" : ""} />{l.name} {p ? `${Math.round(onTimePct(p))}%` : "soon"}</span>; })}{hover !== null && <span className="when">{clock(hover)}</span>}</figcaption>
    </figure>
  );
}
