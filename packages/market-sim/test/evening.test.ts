import { describe, expect, it } from "vitest";
import { breakBridge, changedRows, HOMES, newCity, onTimePct, path, pullLever, run, stats, STALL_PLOTS, tileAt, cell, xy } from "../src/index.ts";
import type { CityState, Trace } from "../src/index.ts";

const pull = (s: CityState, ...pulls: [string, Record<string, unknown>][]) => pulls.reduce((at, [name, args]) => pullLever(at, name, args).state, s);
const whole = (seed: number) => run(newCity(seed), { until: 300, seed, trace: true });
const stormNight = (seed: number) => run(newCity(seed), { until: 138, seed }).state;
const busyPlan = (s: CityState) => pull(s,
  ["hire_ferry", { ferry: "north", until: 200 }], ["hire_ferry", { ferry: "south", until: 260 }], ["call_in_riders", { count: 5, until: 220 }],
  ["set_batch", { size: 3 }], ["open_popup", { isle: "kilnhill" }], ["move_riders", { isle: "kilnhill", count: 3 }]);

/** Every single step of every leg, with the time it starts and ends. Written apart from the simulator on purpose. */
function* steps(trace: Trace) {
  for (const [rider, ...leg] of trace.legs)
    for (let i = 2; i < leg.length; i += 2) {
      const [a, t0, b, t1] = [leg[i - 2]!, leg[i - 1]!, leg[i]!, leg[i + 1]!];
      const [ax, ay] = xy(a), [bx, by] = xy(b);
      const n = Math.max(Math.abs(ax - bx), Math.abs(ay - by));
      const overWater = n > 1 && !tileAt(ax + Math.sign(bx - ax), ay + Math.sign(by - ay));
      if (overWater || n === 0) yield { rider, a, b, t0, t1, ferry: overWater };
      else for (let k = 0; k < n; k++) {
        const at = (j: number) => cell(ax + Math.sign(bx - ax) * j, ay + Math.sign(by - ay) * j);
        yield { rider, a: at(k), b: at(k + 1), t0: t0 + ((t1 - t0) * k) / n, t1: t0 + ((t1 - t0) * (k + 1)) / n, ferry: false };
      }
    }
}

describe("run", () => {
  it("gives the same evening in one go or in uneven pieces, through storm and plan", () => {
    const start = busyPlan(stormNight(4));
    const once = run(start, { until: 300, seed: 9 }).state;
    for (const piece of [0.7, 11.3]) {
      let s = start;
      while (s.city.minute < 300) s = run(s, { until: Math.min(300, s.city.minute + piece), seed: 9 }).state;
      expect(s).toEqual(once);
    }
  });

  it("leaves its input alone and hands back the same object for rows that did not change", () => {
    const before = stormNight(3), copy = structuredClone(before);
    const { state: after } = run(before, { until: 139, seed: 3 });
    expect(before).toEqual(copy);
    const changed = changedRows(before, after);
    const names = new Set(changed.orders.map((o) => o.key));
    for (const o of after.orders) {
      const old = before.orders.find((x) => x.key === o.key);
      expect(names.has(o.key)).toBe(JSON.stringify(old) !== JSON.stringify(o));
    }
    expect(changed.orders.length).toBeLessThan(after.orders.length / 2);
    expect(changed.rules).toBeNull();
  });

  it("needs only the live orders, in any order", () => {
    const s = stormNight(5);
    const live = s.orders.filter((o) => o.state !== "done" && o.state !== "lost").reverse();
    expect(live.length).toBeLessThan(s.orders.length);
    expect(run({ ...s, orders: live }, { until: 300, seed: 1 }).stats).toEqual(run(s, { until: 300, seed: 1 }).stats);
  });

  it("settles every order once and accounts for every coin", () => {
    const { state, stats: n, trace } = whole(5);
    expect(new Set(state.orders.map((o) => o.key)).size).toBe(state.orders.length);
    const done = state.orders.filter((o) => o.state === "done"), late = done.filter((o) => o.doneAt! > o.promisedAt), lost = state.orders.filter((o) => o.state === "lost");
    expect(n).toMatchObject({ done: done.length, late: late.length, onTime: done.length - late.length, lost: lost.length, waiting: state.orders.length - done.length - lost.length });
    expect(lost.length).toBeGreaterThan(0);
    expect(trace!.marks.filter(([, kind]) => kind === "done" || kind === "late" || kind === "lost")).toHaveLength(done.length + lost.length);
    // 36 riders at a quarter coin a minute, half of each dish and the whole fee earned, 12 back when late, half a dish owed when lost.
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    expect(state.city.cash).toBeCloseTo(2000 - 36 * 0.25 * 300 + sum(done.map((o) => o.price / 2 + o.tip)) - 12 * late.length - sum(lost.map((o) => o.price / 2)), 6);
  });

  it("never lets a rider start across a closed bridge or board a ferry that is not running", () => {
    const start = stormNight(8), plan = busyPlan(start);
    const nights = [
      { trace: whole(8).trace!, north: [0, 0], south: [0, 0] },
      { trace: run(plan, { until: 300, seed: 2, trace: true }).trace!, north: [138, 200], south: [138, 260] },
    ] as const;
    let ferries = 0;
    for (const { trace, north, south } of nights) for (const s of steps(trace)) {
      const onto = tileAt(...xy(s.b))?.bridge, from = tileAt(...xy(s.a))?.bridge;
      // The storm is from 130 to 290. Someone already on the deck may run for the shore.
      if (onto === "b" && !from) expect(s.t0 <= 130.6 || s.t0 >= 290, `rider ${s.rider} steps on the bridge at ${s.t0}`).toBe(true);
      if (s.ferry) {
        const [opens, closes] = Math.abs(xy(s.a)[1] - xy(s.b)[1]) > 0 ? north : south;
        expect(s.t0).toBeGreaterThanOrEqual(opens);
        expect(s.t0).toBeLessThanOrEqual(closes + 0.6);
        ferries++;
      }
    }
    expect(ferries).toBeGreaterThan(10);
  });

  it("records a trace that a screen can replay without jumps, ending where the riders are", () => {
    const { trace, state } = whole(7);
    const last = new Map<number, { cell: number; at: number }>();
    for (const [rider, ...leg] of trace!.legs) {
      const seen = last.get(rider!);
      if (seen) expect(leg[0]).toBe(seen.cell);
      if (seen) expect(leg[1]!).toBeGreaterThanOrEqual(seen.at - 0.1);
      for (let i = 3; i < leg.length; i += 2) expect(leg[i]!).toBeGreaterThanOrEqual(leg[i - 2]!);
      last.set(rider!, { cell: leg.at(-2)!, at: leg.at(-1)! });
    }
    state.riders.forEach((r, i) => expect(last.get(i)!.cell).toBe(r.leg?.stops.at(-1)!.cell ?? r.cell));
  });

  it("gathers stranded riders at the broken bridge and sends the rest the long way", () => {
    const { trace } = whole(18);
    const foot = [cell(31, 10), cell(38, 10)];
    const stuck = new Set([...steps(trace!)].filter((s) => s.a === s.b && foot.includes(s.a) && s.t1 - s.t0 > 3).map((s) => s.rider));
    const eastWalk = (from: number, to: number) => [...steps(trace!)].filter((s) => s.a === cell(44, 16) && s.t0 >= from && s.t0 < to).length;
    expect(stuck.size).toBeGreaterThanOrEqual(4);
    expect(eastWalk(140, 180)).toBeGreaterThan(2 * eastWalk(90, 130));
  });

  it("breaks the bridge early when somebody asks, once", () => {
    const calm = run(newCity(2), { until: 90.3, seed: 2 }).state;
    const broken = breakBridge(calm);
    expect(breakBridge(broken)).toBe(broken);
    const { state, trace } = run(broken, { until: 200, seed: 2, trace: true });
    expect(state.city.storm).toEqual({ from: 90.3, until: 250.3, broke: "b" });
    for (const s of steps(trace!)) if (tileAt(...xy(s.b))?.bridge === "b" && !tileAt(...xy(s.a))?.bridge) expect(s.t0).toBeLessThanOrEqual(90.9);
  });
});

describe("the story", () => {
  const nights = [1, 2, 3, 4, 5, 6];
  const mean = (plan: (s: CityState) => CityState) => {
    const ends = nights.map((seed) => ({ start: stats(stormNight(seed)), end: run(plan(stormNight(seed)), { until: 300, seed: seed + 500 }).stats }));
    const avg = (of: (e: (typeof ends)[number]) => number) => ends.reduce((n, e) => n + of(e), 0) / ends.length;
    return { onTime: avg((e) => onTimePct(e.end)), coins: avg((e) => e.end.cash - e.start.cash) };
  };
  it("goes clearly wrong alone, mostly right with a good mix, and broke with everything", () => {
    const alone = mean((s) => s);
    const good = mean((s) => pull(s, ["hire_ferry", { ferry: "north", until: 285 }], ["call_in_riders", { count: 6, until: 285 }], ["set_batch", { size: 2 }]));
    const isles = ["saltgate", "kilnhill", "lantern", "reedside", "moonpier"];
    const everything = mean((s) => pull(busyPlan(s), ["call_in_riders", { count: 7, until: 285 }], ...isles.map((isle): [string, Record<string, unknown>] => ["set_promise", { isle, minutes: 36 }]), ...isles.map((isle): [string, Record<string, unknown>] => ["set_fee", { isle, coins: 7 }])));
    expect(alone.onTime).toBeLessThan(65);
    expect(alone.coins).toBeLessThan(-150);
    expect(good.onTime).toBeGreaterThan(80);
    expect(good.onTime).toBeLessThan(95);
    expect(good.coins).toBeGreaterThan(alone.coins + 200);
    expect(everything.coins).toBeLessThan(alone.coins);
  });
});

describe("path", () => {
  it("goes round when a bridge is out, over water when a ferry runs, and nowhere when cut off", () => {
    const from = STALL_PLOTS.find((p) => p.isle === "lantern")!.door, to = HOMES.find((p) => p.isle === "kilnhill")!.door;
    const uses = (cells: number[], bridge: string) => cells.some((c) => tileAt(...xy(c))?.bridge === bridge);
    expect(uses(path(from, to, ["b", "e", "g"]), "b")).toBe(true);
    const round = path(from, to, ["e", "g"]);
    expect(uses(round, "e") && uses(round, "g")).toBe(true);
    expect([round[0], round.at(-1)]).toEqual([from, to]);
    const ferry = path(from, to, ["e", "g", "north"]);
    expect(ferry.indexOf(cell(38, 7))).toBe(ferry.indexOf(cell(31, 16)) + 1);
    expect(path(from, to, ["a", "c"])).toEqual([]);
  });
});
