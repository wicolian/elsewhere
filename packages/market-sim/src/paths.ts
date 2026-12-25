import { cell, FERRIES, HEIGHT, isWalkable, tileAt, TILES, WIDTH, xy } from "./map.ts";
import type { FerryId, LinkId } from "./map.ts";
import type { Link } from "./types.ts";

export type OpenLinks = readonly Link[] | readonly LinkId[] | ReadonlySet<LinkId>;

/** How many lane tiles a crossing is worth, boarding included. */
export const FERRY_STEPS: Record<FerryId, number> = { north: 15, south: 13 };
const LINKS = ["a", "b", "c", "d", "e", "f", "g", "north", "south"] as const satisfies readonly LinkId[];
const CELLS = WIDTH * HEIGHT;

// Lane tiles are nodes. A ferry is a chain of extra nodes past CELLS, so a plain breadth first search prices it right.
const edges: { to: number; via?: LinkId }[][] = Array.from({ length: CELLS }, () => []);
for (const t of TILES.filter(isWalkable))
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
    const next = tileAt(t.x + dx, t.y + dy);
    if (next && isWalkable(next)) edges[cell(t.x, t.y)]!.push({ to: cell(next.x, next.y), via: next.bridge ?? t.bridge });
  }
for (const via of ["north", "south"] as const) {
  let last = cell(...FERRIES[via].from);
  for (let i = 1; i <= FERRY_STEPS[via]; i++) {
    const next = i === FERRY_STEPS[via] ? cell(...FERRIES[via].to) : edges.push([]) - 1;
    edges[last]!.push({ to: next, via });
    edges[next]!.push({ to: last, via });
    last = next;
  }
}

function buildGraph(open: ReadonlySet<LinkId>) {
  const next = edges.map((es) => es.filter((e) => !e.via || open.has(e.via)).map((e) => e.to));
  const fields = new Map<number, Int16Array>();
  const queue = new Int16Array(edges.length);
  /** Steps from every tile to one door. */
  const fieldTo = (to: number): Int16Array => {
    const known = fields.get(to);
    if (known) return known;
    const steps = new Int16Array(edges.length).fill(-1);
    steps[to] = 0;
    queue[0] = to;
    for (let i = 0, end = 1; i < end; i++)
      for (const n of next[queue[i]!]!) if (steps[n] === -1) {
        steps[n] = steps[queue[i]!]! + 1;
        queue[end++] = n;
      }
    fields.set(to, steps);
    return steps;
  };
  return {
    /** Lane tiles between two cells, or Infinity when no open link joins them. */
    distance: (from: number, to: number): number => {
      const d = fieldTo(to)[from]!;
      return d < 0 ? Infinity : d;
    },
    route(from: number, to: number): number[] {
      const steps = fieldTo(to);
      if (steps[from]! < 0) return [];
      const cells = [from];
      for (let at = from; at !== to; ) {
        at = next[at]!.find((n) => steps[n] === steps[at]! - 1)!;
        if (at < CELLS) cells.push(at);
      }
      return cells;
    },
  };
}
export type Roads = ReturnType<typeof buildGraph>;

const graphs = new Map<number, Roads>();
export function roads(available: OpenLinks): Roads {
  const open = new Set<LinkId>();
  for (const l of available) {
    if (typeof l === "string") open.add(l);
    else if (l.open) open.add(l.key);
  }
  const key = LINKS.reduce((bits, id, i) => (open.has(id) ? bits | (1 << i) : bits), 0);
  let graph = graphs.get(key);
  if (!graph) {
    if (graphs.size >= 8) graphs.delete(graphs.keys().next().value!);
    graphs.set(key, (graph = buildGraph(open)));
  }
  return graph;
}

/** Every cell a rider passes, both ends included. A ferry shows up as a jump between its two landings. */
export const path = (from: number, to: number, openLinks: OpenLinks): number[] => roads(openLinks).route(from, to);

/** The link used by one step of a path, if any. */
export function linkBetween(a: number, b: number): LinkId | undefined {
  const [ax, ay] = xy(a), [bx, by] = xy(b);
  if (Math.abs(ax - bx) + Math.abs(ay - by) > 1) return Math.abs(ax - bx) === 7 ? "north" : "south";
  return tileAt(ax, ay)?.bridge ?? tileAt(bx, by)?.bridge;
}
export const stepsBetween = (a: number, b: number): number => {
  const via = linkBetween(a, b);
  return via === "north" || via === "south" ? FERRY_STEPS[via] : 1;
};
