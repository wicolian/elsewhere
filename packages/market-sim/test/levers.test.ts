import { describe, expect, it } from "vitest";
import { changedRows, HOMES, LeverError, LEVER_TOOLS, newCity, pullLever, run, STALL_PLOTS, stats } from "../src/index.ts";
import type { CityState } from "../src/index.ts";

const storm = run(newCity(11), { until: 160, seed: 11 }).state;
/** Seventy minutes after the bridge broke, with dinners well past their promise. */
const late = run(newCity(5), { until: 200, seed: 5 }).state;
const isleOf = new Map(HOMES.map((h) => [h.id, h.isle]));
const kilnPlots = new Map(STALL_PLOTS.map((p) => [p.id, p.isle]));
const placedAfter = (s: CityState, minute: number) => s.orders.filter((o) => o.placedAt > minute);

const examples: Record<string, Record<string, unknown>> = {
  hire_ferry: { ferry: "north", until: 270 }, call_in_riders: { count: 4, until: 270 }, move_riders: { isle: "kilnhill", count: 3 },
  set_batch: { size: 2 }, set_pick_rule: { rule: "nearest" }, set_fee: { isle: "kilnhill", coins: 6 }, set_promise: { isle: "kilnhill", minutes: 32 },
  pause_orders: { isle: "kilnhill", until: 240 }, cancel_orders: { isle: "kilnhill", late: 0 }, text_customers: { isle: "kilnhill", minutes: 15 }, open_popup: { isle: "kilnhill" },
};

describe("every lever", () => {
  it.each(LEVER_TOOLS.map((t) => t.name))("%s describes itself, never writes the city row and changes something", (name) => {
    const { state, says } = pullLever(late, name, examples[name]!);
    const changed = changedRows(late, state);
    // Reality changes minute and cash all the time. A lever that wrote them would clash on every merge.
    expect(changed.city).toBeNull();
    expect(changed.rules !== null || changed.riders.length + changed.orders.length + changed.stalls.length + changed.links.length > 0).toBe(true);
    expect(says).toMatch(/^[A-Z][^\u2013\u2014\u00b7]+[^.]$/);
  });

  it.each([
    ["hire_ferry", { ferry: "west", until: 270 }], ["hire_ferry", { ferry: "north", until: 165 }], ["set_batch", { size: 2.5 }], ["set_batch", { size: 9 }],
    ["set_fee", { isle: "kilnhill" }], ["set_fee", { isle: "constructor", coins: 3 }], ["set_batch", { size: 2, cash: 1 }], ["call_in_riders", { count: 13, until: 270 }], ["toString", {}],
  ])("refuses %s %j with a sentence", (name, args) => {
    expect(() => pullLever(storm, name, args)).toThrow(LeverError);
  });
});

it("a cancelled order is refunded in the effect at once and in the books exactly once", () => {
  const { state, effects } = pullLever(late, "cancel_orders", { isle: "kilnhill", late: 0 });
  const gone = state.orders.filter((o) => o.state === "lost" && o.doneAt === null);
  expect(gone.length).toBeGreaterThan(0);
  expect(gone.every((o) => isleOf.get(o.home) === "kilnhill")).toBe(true);
  expect(effects).toHaveLength(1);
  expect(effects[0]!.to.map((p) => p.coins)).toEqual(gone.map((o) => o.price + o.tip));
  const before = stats(late), after = stats(state);
  expect(after.lost).toBe(before.lost + gone.length);
  expect(after.waiting).toBe(before.waiting - gone.length);
  expect(before.cash - after.cash).toBeCloseTo(gone.reduce((n, o) => n + o.price / 2, 0), -0.5);
  const later = run(state, { until: 300, seed: 1 }).state;
  expect(later.orders.filter((o) => o.state === "lost")).toHaveLength(later.city.tally.lost);
  expect(gone.every((o) => later.orders.find((x) => x.key === o.key)!.state === "lost")).toBe(true);
});

it("a paused isle gets no new orders until the pause ends", () => {
  const paused = pullLever(storm, "pause_orders", { isle: "kilnhill", until: 200 }).state;
  const orders = placedAfter(run(paused, { until: 260, seed: 1 }).state, 160).filter((o) => isleOf.get(o.home) === "kilnhill");
  expect(Math.min(...orders.map((o) => o.placedAt))).toBeGreaterThanOrEqual(200);
});

it("no rider ever carries more than the batch, and bigger batches are really used", () => {
  let s = pullLever(storm, "set_batch", { size: 2 }).state, most = 0;
  while (s.city.minute < 260) {
    s = run(s, { until: s.city.minute + 1, seed: 1 }).state;
    most = Math.max(most, ...s.riders.map((r) => r.carrying.length));
  }
  expect(most).toBe(2);
});

it("extra riders are paid and work until their shift ends, then take nothing new", () => {
  const hired = pullLever(storm, "call_in_riders", { count: 4, until: 220 }).state;
  const atEnd = run(hired, { until: 220, seed: 1 }).state, later = run(atEnd, { until: 300, seed: 1 }).state;
  const extras = new Set(hired.riders.filter((r) => r.hired).map((r) => r.key));
  expect(extras.size).toBe(4);
  expect(new Set(hired.riders.map((r) => r.key)).size).toBe(40);
  const taken = (s: CityState) => s.orders.filter((o) => o.rider && extras.has(o.rider)).map((o) => o.key);
  expect(taken(atEnd).length).toBeGreaterThan(8);
  expect(taken(later)).toEqual(taken(atEnd));
});

it("riders moved to an isle take only what is cooked there, and a pop-up feeds only its own isle", () => {
  const kitchen = pullLever(storm, "open_popup", { isle: "kilnhill" }).state;
  const popup = kitchen.stalls.find((x) => x.popup)!;
  const moved = pullLever(kitchen, "move_riders", { isle: "kilnhill", count: 3 }).state;
  const locals = new Set(moved.riders.filter((r) => r.base === "kilnhill").map((r) => r.key));
  const before = new Set(moved.orders.filter((o) => o.rider).map((o) => o.key));
  const end = run(moved, { until: 280, seed: 1 }).state;
  const theirs = end.orders.filter((o) => o.rider && locals.has(o.rider) && !before.has(o.key));
  const kilnStalls = new Set(end.stalls.filter((x) => kilnPlots.get(x.plot) === "kilnhill").map((x) => x.key));
  expect(theirs.length).toBeGreaterThan(5);
  expect(theirs.every((o) => kilnStalls.has(o.stall))).toBe(true);
  const fromPopup = end.orders.filter((o) => o.stall === popup.key);
  expect(fromPopup.length).toBeGreaterThan(5);
  expect(fromPopup.every((o) => isleOf.get(o.home) === "kilnhill")).toBe(true);
});
