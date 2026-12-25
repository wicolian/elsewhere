import type { PlaceKind } from "day-rules";
import { between, layRoad, type Road } from "./road";

export type Plot = {
  key: string;
  kind: PlaceKind;
  from: number;
  until: number;
  /** yours stand behind the road, what others took over stands in front */
  mine: boolean;
  /** you only have to be near: it runs along the road and other things fit into it */
  light: boolean;
  state: "on" | "off" | "later";
  people: { coat: number; child: boolean }[];
  /** this copy changed it, so it prints in full colour */
  changed: boolean;
  trouble: boolean;
};

/** What one picture of a day shows. The town knows nothing about Convex, plans or agents. */
export type View = {
  start: number;
  end: number;
  /** the minute you are standing at */
  you: number;
  plots: Plot[];
  /** stretches where the day does not work: the road is broken there */
  cracks: { from: number; until: number }[];
  /** where the trouble began, so the road breaks from there outwards */
  epicentre: number;
};

export type Actor = Plot & {
  /** the minute its building stands at. Neighbours that would overlap are nudged apart */
  seat: number;
  side: number;
  onRoad: number;
  later: number;
  slot: number;
  lean: number;
  size: number;
  /** 0 to 1 while it hops to a new time */
  hop: number;
  age: number;
};

export const TILE = 10;
/** Building width along the road, with a little air. */
const ROOM = 2.45;

/** In seconds. By then the longest way is over, and so is the wait for the road to break at its far end. */
const LONG_ENOUGH = 60;

const ease = (from: number, to: number, k: number) =>
  Math.abs(to - from) < 0.002 ? to : from + (to - from) * k;

/** One day on the move. `show` says how it should be, `step` walks everything there. */
export class Stage {
  readonly actors = new Map<string, Actor>();
  /** how broken each ten minutes of road is, 0 to 1 */
  tiles: number[] = [];
  /** Goes up with everything that changes the picture. While it stands still, so does the town. */
  version = 0;
  you: number;
  road: Road;
  private view: View;
  private crackedAt = 0;
  private wasRoad: Road | null = null;
  private morph = 1;
  private clock = 0;

  constructor(view: View, aspect = 1.6) {
    this.view = view;
    this.you = view.you;
    this.road = layRoad(view.start, view.end, aspect);
    this.show(view);
    for (const actor of this.actors.values()) actor.age = 1;
  }

  show(view: View) {
    const cracks = JSON.stringify(view.cracks);
    if (cracks !== JSON.stringify(this.view.cracks)) this.crackedAt = this.clock;
    this.view = view;
    this.version++;
    const seats = this.seat(view.plots);
    let late = 0;
    const kept = new Set(view.plots.map((plot) => plot.key));
    for (const key of this.actors.keys()) if (!kept.has(key)) this.actors.delete(key);
    for (const plot of view.plots) {
      const slot = plot.state === "later" ? late++ : 0;
      const old = this.actors.get(plot.key);
      if (old) {
        if (Math.abs(old.seat - seats.get(plot.key)!) > 12 || old.mine !== plot.mine)
          old.hop = Math.max(old.hop, 0.001);
        Object.assign(old, plot, { slot });
      } else {
        const on = plot.state === "on" ? 1 : 0;
        const seat = seats.get(plot.key)!;
        const side = plot.mine ? 1 : -1;
        this.actors.set(plot.key, {
          ...plot,
          seat,
          side,
          slot,
          onRoad: on,
          later: plot.state === "later" ? 1 : 0,
          lean: 0,
          size: 1,
          hop: 0,
          age: 0,
        });
      }
    }
  }

  /** Lay the road for a picture of this shape. When it needs another number of rows, the road bends over to it. */
  shape(aspect: number) {
    const next = layRoad(this.view.start, this.view.end, aspect);
    if (next.rows !== this.road.rows || next.start !== this.road.start || next.end !== this.road.end) {
      this.wasRoad = this.road;
      this.morph = 0;
    }
    this.next = next;
    this.road =
      this.wasRoad && this.morph < 1
        ? between(this.wasRoad, next, this.morph * this.morph * (3 - 2 * this.morph))
        : next;
  }
  private next: Road | null = null;

  /** Everything is where it belongs at once, for whoever asked for less motion. */
  settle(aspect: number) {
    this.shape(aspect);
    this.step(LONG_ENOUGH);
    this.shape(aspect);
  }

  step(seconds: number) {
    const go = (from: number, to: number, k: number) => {
      const next = ease(from, to, k);
      if (next !== from) this.version++;
      return next;
    };
    /** From 0 to 1 in this many seconds. */
    const pass = (from: number, takes: number) => {
      if (from < 1) this.version++;
      return Math.min(1, from + seconds / takes);
    };
    this.clock += seconds;
    const k = 1 - Math.exp(-seconds * 5);
    this.morph = pass(this.morph, 0.9);
    this.you = go(this.you, this.view.you, 1 - Math.exp(-seconds * 3.2));
    const seats = this.seat(this.view.plots);
    for (const actor of this.actors.values()) {
      actor.seat = go(actor.seat, seats.get(actor.key)!, k);
      actor.side = go(actor.side, actor.mine ? 1 : -1, k);
      actor.onRoad = go(actor.onRoad, actor.state === "on" ? 1 : 0, k);
      actor.later = go(actor.later, actor.state === "later" ? 1 : 0, k);
      actor.lean = go(actor.lean, actor.trouble ? 1 : 0, k);
      actor.age = pass(actor.age, 0.5);
      if (actor.hop > 0) actor.hop = pass(actor.hop, 0.75) % 1;
    }
    const { start, end, cracks, epicentre } = this.view;
    const count = Math.ceil((end - start) / TILE);
    if (this.tiles.length !== count) this.tiles = Array.from({ length: count }, () => 0);
    const waited = this.clock - this.crackedAt;
    for (let i = 0; i < count; i++) {
      const minute = start + (i + 0.5) * TILE;
      if (waited < Math.abs(minute - epicentre) * 0.0028) continue;
      const broken = cracks.some((crack) => minute > crack.from && minute < crack.until) ? 1 : 0;
      this.tiles[i] = go(this.tiles[i]!, broken, k);
    }
  }

  private seat(plots: Plot[]) {
    const seats = new Map(plots.map((plot) => [plot.key, (plot.from + plot.until) / 2]));
    const apart = (ROOM / (this.next ?? this.road).hour) * 60;
    for (const mine of [true, false]) {
      const row = plots.filter((plot) => plot.mine === mine && plot.state === "on");
      row.sort((a, b) => seats.get(a.key)! - seats.get(b.key)! || a.key.localeCompare(b.key));
      for (let round = 0; round < 12; round++) {
        for (let i = 1; i < row.length; i++) {
          const [a, b] = [row[i - 1]!.key, row[i]!.key];
          const short = apart - (seats.get(b)! - seats.get(a)!);
          if (short <= 0) continue;
          seats.set(a, Math.max(this.view.start + 10, seats.get(a)! - short / 2));
          seats.set(b, seats.get(b)! + short / 2);
        }
      }
    }
    return seats;
  }
}
