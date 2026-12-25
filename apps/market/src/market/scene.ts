import { HOMES, MIN_PER_REAL_MS, xy, type Link, type LinkId, type Trace } from "market-sim";
import type { Scene, Spot } from "../press/model";
import type { CityView } from "./types";

const spot = (cell: number): Spot => { const [x, y] = xy(cell); return { x, y }; };
const homeAt = new Map(HOMES.map((h) => [h.id, h]));
const homesByDoor = new Map<number, { x: number; y: number }[]>();
for (const h of HOMES) homesByDoor.set(h.door, [...(homesByDoor.get(h.door) ?? []), h]);

/** Where somebody is on a path of corner points with times, and what is left of it. */
function along(stops: { cell: number; at: number }[], minute: number): { at: Spot; face: number; rest: Spot[] } {
  const last = stops[stops.length - 1]!;
  if (minute >= last.at || stops.length === 1) return { at: spot(last.cell), face: 0, rest: [] };
  let i = 0; while (i < stops.length - 2 && stops[i + 1]!.at <= minute) i++;
  const a = stops[i]!, b = stops[i + 1]!, p = spot(a.cell), q = spot(b.cell), u = Math.min(1, Math.max(0, (minute - a.at) / Math.max(1e-6, b.at - a.at)));
  const at = { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u };
  return { at, face: -Math.atan2(q.y - p.y, q.x - p.x), rest: [at, ...stops.slice(i + 1).map((s) => spot(s.cell))] };
}
const linkState = (links: Link[]) => ({
  closed: Object.fromEntries(links.filter((l) => l.key.length === 1 && !l.open).map((l) => [l.key, 1])) as Partial<Record<LinkId, number>>,
  ferries: Object.fromEntries(links.filter((l) => l.key.length > 1 && l.open).map((l) => [l.key, 1])) as Scene["ferries"],
});

export const minuteNow = (c: CityView) => c.minute + (c.awake ? Math.max(0, Date.now() - c.realAt) * MIN_PER_REAL_MS : 0);
export const stormAt = (s: { from: number; until: number } | null, m: number) => (s && m >= s.from && m < s.until ? Math.min(1, (m - s.from) / 3, (s.until - m) / 6) : 0);

export function cityScene(c: CityView, minute: number): Scene {
  const riders: Scene["riders"] = [], trails: Scene["trails"] = [];
  for (const r of c.riders) {
    const load = Math.min(3, r.carrying.length), p = r.leg ? along(r.leg.stops, minute) : { at: spot(r.cell), face: 0, rest: [] };
    riders.push({ ...p.at, face: p.face, load, hired: r.hired }); if (p.rest.length > 1) trails.push({ points: p.rest, load });
  }
  const waiting = c.orders.filter((o) => o.state !== "done" && o.state !== "lost" && minute > o.promisedAt - 6).map((o) => {
    const h = homeAt.get(o.home)!; return { x: h.x, y: h.y, heat: Math.min(1, Math.max(0, (minute - o.promisedAt + 6) / 26)) };
  });
  return { riders, trails, waiting, ...linkState(c.links), storm: stormAt(c.storm, minute) };
}

/** Sort a recorded evening once, so any minute of it can be drawn. */
export function replay(trace: Trace, links: Link[]) {
  const legs = new Map<number, { cell: number; at: number }[][]>();
  for (const l of trace.legs) { const stops = []; for (let i = 1; i + 1 < l.length; i += 2) stops.push({ cell: l[i]!, at: l[i + 1]! }); if (stops.length) legs.set(l[0]!, [...(legs.get(l[0]!) ?? []), stops]); }
  for (const list of legs.values()) list.sort((a, b) => a[0]!.at - b[0]!.at);
  const open = new Map<number, { from: number; to: number }[]>();
  for (const [at, kind, cell] of [...trace.marks].sort((a, b) => a[0] - b[0])) {
    if (kind === "placed") open.set(cell, [...(open.get(cell) ?? []), { from: at, to: Infinity }]);
    else if (kind === "done" || kind === "late" || kind === "lost") { const w = open.get(cell)?.find((o) => o.to === Infinity); if (w) w.to = at; }
  }
  const storm = trace.marks.find((m) => m[1] === "storm")?.[0], state = linkState(links);
  return (minute: number): Scene => {
    const riders: Scene["riders"] = [], trails: Scene["trails"] = [];
    for (const list of legs.values()) {
      let i = 0; while (i < list.length - 1 && list[i + 1]![0]!.at <= minute) i++;
      const p = along(list[i]!, minute); riders.push({ ...p.at, face: p.face, load: i % 2, hired: false }); if (p.rest.length > 1) trails.push({ points: p.rest, load: i % 2 });
    }
    const waiting: Scene["waiting"] = [];
    for (const [door, list] of open) list.forEach((o, i) => { if (minute > o.from + 16 && minute < o.to) { const hs = homesByDoor.get(door); const h = hs?.[i % hs.length] ?? spot(door); waiting.push({ x: h.x, y: h.y, heat: Math.min(1, (minute - o.from - 16) / 26) }); } });
    return { riders, trails, waiting, ...state, storm: storm !== undefined && minute > storm ? 0.6 : 0, own: true };
  };
}
