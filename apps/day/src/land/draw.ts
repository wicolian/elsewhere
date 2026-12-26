import { clamp, lerp, hourPos, place, type Cut, type Model, type Land } from "./layout";
import { ground } from "./ground";
import { light } from "./light";
import { scenery } from "./scenery";
import { toy } from "./toys";
export type Brush = CanvasRenderingContext2D;
export type Piece = { name: string; x: number; y: number; s: number; kind: number; z: number; tilt?: number };
export const ease = (n: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(n, 0, 1));
export type Drawing = {
  model: Model;
  prior?: Model;
  land: Land;
  progress: number;
  breakage: number;
  flood: number;
  clock: number;
  drag?: { key: string; minute: number };
  rebound?: { key: string; minute: number };
  onWalk: boolean;
  welcome?: number;
  actor?: number;
  dramatic?: boolean;
};
export function draw(
  c: Brush,
  {
    model: m,
    prior,
    land: l,
    progress: f,
    breakage,
    flood,
    clock,
    drag,
    rebound,
    onWalk,
    welcome,
    actor,
    dramatic,
  }: Drawing,
) {
  const { copy: comparison, span } = m;
  const { u, w } = l;
  const full = !comparison;
  const tiny = u < 42;
  const vertical = l.angle > 1;
  const k = w / m.land.w;
  const night = onWalk ? ease((clock - 1020) / 265) : 0;
  const ink = comparison || flood < 1 ? 1 : 0;
  const broken = breakage > 0;
  const cuts = broken ? m.damage.map(([a, b]): Cut => [a * k, b * k]) : [];
  const falling = (p: number) => cuts.some(([a, b]) => p > a && p < b);
  const drop = vertical ? 0.108 : dramatic ? 0.8 : 0.354;
  const shift = (p: number) => (falling(p) ? drop * u * breakage : 0);
  const offset = (p: number) =>
    cuts.reduce((s, [a, b]) => s + (p < a ? -0.085 : p > b ? 0.085 : 0), 0) *
    breakage *
    u *
    (dramatic ? 2.38 : 1);
  const inkAt = (p: number, paint = false, bad = false) =>
    bad ? 2 : paint || (p < w * flood && full) ? 0 : ink;
  const h = (vertical ? 1.426 : tiny ? 1.23 : 1.9) * u;
  ground(c, l, h, cuts, offset, drop, breakage, ink, flood, full);
  const pieces: Piece[] = [];
  function add(
    name: string,
    p: number,
    z: number,
    s: number,
    kind = inkAt(p),
    lift = 0,
    tilt = 0,
    ground = p,
  ) {
    const { x, y } = place(l, p + offset(ground), z);
    pieces.push({ name, x, y: y + shift(ground) - lift, s, kind, z: y, tilt });
  }
  const actorInk = actor;
  const near = scenery(m, l, h, add);
  for (const pin of m.stops) {
    const original = prior?.stops.find((s) => s.t.key === pin.t.key);
    const t = pin.t;
    const delta =
      original &&
      (pin.t.state !== original.t.state ||
        pin.t.doer !== original.t.doer ||
        pin.kind !== original.kind ||
        original.t.start !== t.start ||
        original.paint !== pin.paint);
    const pick = drag?.key === t.key;
    const returning = rebound?.key === t.key;
    const p = returning
      ? lerp(hourPos(l, span, rebound.minute), pin.pos * k, f + 0.11 * Math.sin(Math.PI * f))
      : pick
        ? hourPos(l, span, drag.minute) + (vertical ? pin.height * 0.48 : 0)
        : original
          ? lerp(original.pos / prior!.land.w, pin.pos / m.land.w, f) * w
          : pin.pos * k;
    const lift = returning
      ? 0.52 * u * (1 - f)
      : pick
        ? 0.58 * u
        : delta
          ? Math.sin(f * Math.PI) * (tiny ? 0.71 : 0.5) * u
          : 0;
    const size = (pin.size * u) / m.land.u;
    const color = inkAt(p, (comparison || flood < 1) && pin.paint, pin.bad && !comparison);
    const pigment = delta && f < 0.68 && comparison ? 1 : color;
    const kind = delta && f < 0.465 ? original.kind : pin.kind;
    const depth = (pin.depth * u) / m.land.u;
    add(kind, p, depth, size, pigment, lift, delta ? Math.sin(f * 2 * Math.PI) * 0.092 : 0);
    if (t.state !== "on" && (!delta || f > 0.48)) pieces.at(-1)!.kind = 3;
    if (t.state === "on" && !vertical) {
      const actor = m.day.people.find((pp) => pp.key === t.doer);
      const person = actor?.ink ?? 0;
      const big = !!actor && person !== 0 && pin.paint;
      const edge = cuts.find(([left, right]) => p > left && p < right);
      const px = Math.min((edge?.[1] ?? w) - 0.16 * u, p + Math.min(size * 0.431, u * 0.48));
      add("person" + (person % 5), px, 0.178 * u, (big ? 0.744 : 0.383) * u, pigment, lift, 0, p);
      const other = m.day.people.find((pp) => t.with.includes(pp.key) && pp.role !== "desk");
      if (other && !tiny && (welcome === undefined || other.ink !== actorInk))
        add(
          "person" + (other.ink % 5),
          px - 0.213 * u,
          0.206 * u,
          (other.role === "child" ? 0.263 : 0.34) * u,
          pigment,
          lift,
          0,
          p,
        );
    }
  }
  if (!vertical) {
    const p = w - 0.97 * u;
    if (m.day.things.length && near(p) > 1.06) add("home", p, -0.067 * u, 1.115 * u, inkAt(p));
    if (near(w * 0.048) > 1.14) add("tree1", w * 0.048, -0.037 * u, 0.946 * u);
  }
  if (welcome !== undefined) {
    const anchor = m.stops.find((p) => p.kind === "home")?.pos ?? w - 0.97 * u;
    const dest = anchor * k;
    add(
      "person" + ((actor ?? 3) % 5),
      lerp(0.06 * w, dest, welcome),
      h * 0.452,
      (0.56 + 0.07 * Math.abs(Math.sin(welcome * 24))) * u,
      0,
      0,
      0.09 * Math.sin(welcome * 30),
    );
    pieces.at(-1)!.z = 1e6;
  }
  if (onWalk) {
    add(
      "person0",
      hourPos(l, span, clock) + (vertical ? 0.283 * u : 0),
      h * 0.47,
      vertical ? 0.59 * u : 0.687 * u,
      0,
    );
    pieces.at(-1)!.z = 1e6;
  }
  pieces.sort((a, b) => a.z - b.z);
  for (const item of pieces) {
    const img = toy(item.name);
    if (!img) continue;
    const { x, y, s, kind } = item;
    const a = img.width;
    c.save();
    c.translate(x, y);
    c.rotate(item.tilt ?? 0);
    if (kind === 3) c.globalAlpha = 0.48;
    // What a plan takes away stands there in red, half gone.
    c.drawImage(img, 0, (kind === 3 ? (comparison ? 2 : 1) : kind) * a, a, a, -s * 1.5, -s * 2, s * 3, s * 3);
    c.restore();
  }
  light(c, l, pieces, flood, night, clock, onWalk, welcome);
}
