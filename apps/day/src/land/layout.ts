import { changes, canDoNothing, problems, type Day, type Thing } from "day-rules";

export type Land = { x: number; y: number; w: number; u: number; angle: number };
export type Span = { start: number; end: number };
export type Pin = {
  t: Thing;
  at: number;
  pos: number;
  size: number;
  depth: number;
  kind: string;
  height: number;
  paint: boolean;
  bad: boolean;
  drop: number;
};
export type Cut = [number, number];
export type Model = {
  real?: Day;
  land: Land;
  day: Day;
  span: Span;
  copy: boolean;
  stops: Pin[];
  care: Thing[];
  damage: Cut[];
};
export type Look = {
  /** Set this only in a copy. White plaster means unchanged. */
  real?: Day;
  span?: Span;
  broken?: ReadonlySet<string>;
  changed?: ReadonlySet<string>;
  ghosts?: boolean;
};

export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
export const lerp = (from: number, to: number, f: number) => from + (to - from) * f;
export function bounds(days: Day[]): Span {
  const things = days.flatMap((d) => d.things);
  return {
    start: Math.min(480, ...things.map((t) => Math.floor(t.start / 60) * 60)),
    end: Math.max(1320, ...things.map((t) => Math.ceil(t.end / 60) * 60)),
  };
}
export const hourPos = (land: Land, span: Span, m: number) =>
  land.u * 0.78 + ((land.w - land.u * 1.56) * (m - span.start)) / (span.end - span.start);
export const place = (l: Land, pos: number, z = 0) => ({
  x: l.x + (pos - l.w * 0.5) * Math.cos(l.angle) - Math.sin(l.angle) * z,
  y: l.y + (pos - l.w * 0.5) * Math.sin(l.angle) + Math.cos(l.angle) * z,
});
export const moveLand = (a: Land, b: Land, f: number) => ({
  x: lerp(a.x, b.x, f),
  y: lerp(a.y, b.y, f),
  w: lerp(a.w, b.w, f),
  u: lerp(a.u, b.u, f),
  angle: lerp(a.angle, b.angle, f),
});
/** How many buildings stand there in red. Whoever says a number says this one. */
export const redIn = (day: Day) =>
  arrange({ x: 0, y: 0, w: 1000, u: 64, angle: 0 }, day).stops.filter(({ bad }) => bad).length;
const heights: Record<string, number> = {
  hotel: 1.54,
  airport: 1.28,
  station: 1.15,
  party: 1.11,
  office: 1.64,
  home: 1.02,
  school: 1.26,
  clinic: 1.14,
  pool: 0.73,
  online: 0.92,
};
const widths: Record<string, number> = {
  office: 1.2,
  home: 1.06,
  school: 1.16,
  clinic: 1.04,
  cafe: 1.08,
  party: 1.14,
  pool: 1.1,
  online: 0.88,
};
const byTime = (a: Thing, b: Thing) => a.start - b.start;
const kindOf = (t: Thing) =>
  t.place === "work"
    ? "office"
    : t.place === "food" && /birthday/i.test(t.title)
      ? "party"
      : t.place === "other"
        ? (NAMED.find(([said]) => said.test(t.title))?.[1] ?? "other")
        : t.place;
/** A place that is none of the kinds is drawn as what goes on there. No plan reads this. */
const NAMED: [RegExp, string][] = [
  [
    /\b(?:music|violin|piano|guitar|drums?|cello|flute|singing|choir|band|orchestra|concert|recital|theatre|theater)\b/i,
    "stage",
  ],
  [/\b(?:lesson|class|course|tutor|tutoring|exam|lecture|library)\b/i, "school"],
];
export function arrange(
  land: Land,
  day: Day,
  { real, span = bounds([day]), broken, changed, ghosts = !!real }: Look = {},
): Model {
  const { w, u, angle } = land;
  const paint = changed ?? new Set(real ? changes(real, day).map((c) => c.thing) : []);
  const bad = broken ?? new Set(problems(day, real).flatMap((p) => p.things));
  const vertical = angle > 1;
  const care = day.things.filter((t) => t.light && t.state === "on").sort(byTime);
  const stops: Pin[] = day.things
    .filter((t) => (t.state === "on" ? !t.light : ghosts))
    .sort(byTime)
    .map((t, i, arr) => {
      const at = hourPos(land, span, t.start);
      const prev = arr[i - 1],
        next = arr[i + 1];
      const near = Math.min(next ? next.start - t.start : 240, prev ? t.start - prev.start : 240);
      const kind = kindOf(t);
      const wide = t.state !== "on" ? 0.65 : kind === "office" && u < 36 ? 1.02 : (widths[kind] ?? 1);
      const ordinary = near >= 75 ? 1 : near >= 55 ? 0.87 : near >= 40 ? 0.76 : 0.61;
      const scale = wide * (vertical ? (kind === "office" ? 0.6 : near >= 75 ? 0.77 : 0.63) : ordinary);
      const depth = vertical ? ALONG : near < 55 ? (i % 2 ? 0.156 : -0.39) : -0.082;
      return {
        t,
        at,
        pos: clamp(at, 0.62 * u, w - 0.62 * u),
        kind,
        size: scale * u,
        height: (heights[kind] ?? 1) * scale * u,
        paint: paint.has(t.key),
        bad: bad.has(t.key),
        depth: depth * u,
        drop: 0,
      };
    });
  separate(stops, w, u, vertical);
  const damage: Cut[] = [];
  if (!real) {
    // Losing a carer affects the places you could only get to with their help.
    for (const t of care.filter((t) => bad.has(t.key))) {
      const from = hourPos(land, span, t.start),
        to = hourPos(land, span, t.end);
      const alone = !stops.some((s) => s.bad && s.t.start < t.end && s.t.end > t.start);
      if (
        alone ||
        day.blocks.some((b) => b.who === t.doer && canDoNothing(b) && b.from < t.end && b.until > t.start)
      ) {
        for (const p of stops) if (p.at >= from && p.at < to) p.bad = true;
        damage.push([from, to]);
      }
    }
    for (const [i, p] of stops.entries()) {
      if (!p.bad) continue;
      const left = stops[i - 1],
        right = stops[i + 1];
      let a = Math.max(0.08 * u, p.pos - (vertical ? p.height : 0.875 * u));
      let b = Math.min(w - 0.08 * u, p.pos + (vertical ? 0.21 : 0.875) * u);
      if (left && !left.bad) a = Math.max(a, (left.pos + p.pos) / 2);
      if (right && !right.bad) b = Math.min(b, (right.pos + p.pos) / 2);
      if (a < b) damage.push([a, b]);
      p.drop = (vertical ? 0.108 : 0.354) * u;
    }
  }
  const merged: Cut[] = [];
  for (const cut of damage.sort((a, b) => a[0] - b[0])) {
    const previous = merged.at(-1);
    if (previous && cut[0] < previous[1] + 0.18 * u) previous[1] = Math.max(previous[1], cut[1]);
    else merged.push(cut);
  }
  return { land, day, real, copy: !!real, span, care, stops, damage: merged };
}

/** Keep the true minute as the pivot until adjacent silhouettes touch. */
function separate(stops: Pin[], w: number, u: number, vertical: boolean) {
  if (vertical) return standAside(stops, u);
  const room = (w - u) / Math.max(stops.length, 1);
  const gap = (a: Pin, b: Pin) => Math.min(room, 0.8 * u, (a.size + b.size) * 0.518);
  for (const [i, p] of stops.entries()) {
    const prev = stops[i - 1];
    if (prev) p.pos = Math.max(p.pos, prev.pos + gap(prev, p));
  }
  const last = stops.at(-1);
  if (last) last.pos = Math.min(last.pos, w - u * 0.42);
  for (let i = stops.length - 2; i >= 0; i--) {
    const a = stops[i]!,
      b = stops[i + 1]!;
    a.pos = Math.min(a.pos, b.pos - gap(a, b));
  }
}

/** Down a phone an hour is only as high as half a building. Every one stands at its hour, and two that would touch stand on either side of the street. */
function standAside(stops: Pin[], u: number) {
  let isLeft = true;
  for (const [i, p] of stops.entries()) {
    p.pos = p.at + p.height * 0.39;
    const prev = stops[i - 1];
    if (!prev || p.pos - prev.pos >= p.height) continue;
    if (i === 1 || prev.depth === ALONG * u) {
      prev.depth = ASIDE * u;
      isLeft = true;
    }
    p.depth = (isLeft ? -ASIDE : ASIDE) * u;
    isLeft = !isLeft;
  }
}
const ALONG = -0.114,
  ASIDE = 0.4;
