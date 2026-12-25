import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../example/convex/_generated/api.js";
import { start } from "./setup.js";

const MINUTE = 60_000;
let t: ReturnType<typeof start>;

beforeEach(() => {
  vi.useFakeTimers();
  t = start();
});
afterEach(() => void vi.useRealTimers());

const open = (name = "plan", more: { kind?: "decision" | "dream"; from?: string; clock?: number } = {}) =>
  t.mutation(api.worlds.open, { name, ...more });
const hire = (name: string, world?: string) => t.mutation(api.shop.hire, { name, zone: 1, dish: "Noodles", world });
const zone = (world?: string) => t.query(api.shop.zone, { zone: 1, world });
const merge = (id: string, settle?: Record<string, "reality" | "world">) => t.mutation(api.worlds.merge, { id, settle });
const outbox = () => t.query(api.shop.outbox, {});

describe("merging", () => {
  test("rows that point at each other still do, whichever came first", async () => {
    const world = await open();
    await t.mutation(api.shop.placeTogether, { dishes: ["Noodles", "Tea"], world });
    const { courier } = await hire("Ana", world);

    const result = await merge(world);
    expect(result).toMatchObject({ ok: true, added: 4, changed: 0, removed: 0, sent: 0 });

    const [noodles, tea, hers] = await t.query(api.shop.orders, {});
    expect(noodles!.together).toEqual([tea!._id]);
    expect(tea!.together).toEqual([noodles!._id]);
    const [ana] = await zone();
    expect(hers!.courier).toBe(ana!._id);
    expect(result.ok && result.ids[courier]).toBe(ana!._id);
  });

  test("one clash holds back everything: other rows, new rows and effects", async () => {
    const [a, b] = [await hire("Ana"), await hire("Ben")];
    const world = await open();
    await t.mutation(api.shop.setLoad, { courier: a.courier, load: 5, world });
    await t.mutation(api.shop.setLoad, { courier: b.courier, load: 5, world });
    await t.mutation(api.shop.cancel, { order: a.order, customer: "Mia", world });
    await hire("Cem", world);
    await t.mutation(api.shop.setLoad, { courier: b.courier, load: 9 });
    const before = [await zone(), await t.query(api.shop.orders, {})];

    const result = await merge(world);
    expect(result).toEqual({
      ok: false,
      clashes: [{
        key: `couriers/${b.courier}/load`,
        table: "couriers", id: b.courier, field: "load",
        base: 1, reality: 9, world: 5,
        why: "both-changed",
      }],
    });
    await t.settle();
    expect([await zone(), await t.query(api.shop.orders, {})]).toEqual(before);
    expect(await outbox()).toEqual([]);
    expect((await t.query(api.worlds.get, { id: world }))?.state).toBe("open");
  });

  // What each side did to one courier, the clash it makes, and what is left after settling it each way.
  test.each([
    { ours: "load", theirs: "load", key: "/load", why: "both-changed", world: [{ load: 5 }], reality: [{ load: 9 }] },
    { ours: "load", theirs: "gone", key: "", why: "removed-in-reality", world: [{ load: 5 }], reality: [] },
    { ours: "gone", theirs: "load", key: "", why: "removed-in-world", world: [], reality: [{ load: 9 }] },
  ] as const)("$why: nothing merges until it is settled, and then it goes the way that was chosen", async (one) => {
    for (const choice of ["world", "reality"] as const) {
      t = start();
      const { courier } = await hire("Ana");
      const id = await open();
      const act = (what: "load" | "gone", load: number, world?: string) =>
        what === "gone" ? t.mutation(api.shop.letGo, { courier, world }) : t.mutation(api.shop.setLoad, { courier, load, world });
      await act(one.ours, 5, id);
      await act(one.theirs, 9);

      const clash = { key: `couriers/${courier}${one.key}`, why: one.why };
      expect((await t.query(api.worlds.preview, { id })).clashes).toMatchObject([clash]);
      expect(await merge(id)).toMatchObject({ ok: false, clashes: [clash] });
      expect(await merge(id, { [clash.key]: choice })).toMatchObject({ ok: true });
      expect(await zone()).toMatchObject(one[choice]);
    }
  });

  test("different fields of one row are not a clash", async () => {
    const { courier } = await hire("Ana");
    const world = await open();
    await t.mutation(api.shop.setLoad, { courier, load: 5, world });
    await t.mutation(api.shop.rename, { courier, name: "Anna" });
    expect(await merge(world)).toMatchObject({ ok: true, changed: 1 });
    expect(await zone()).toMatchObject([{ name: "Anna", load: 5 }]);
  });

  test("a merge does not leak into worlds that opened earlier", async () => {
    await hire("Ana");
    const [one, other] = [await open("one"), await open("other")];
    await hire("Ben", one);
    await merge(one);
    expect((await zone()).length).toBe(2);
    expect((await zone(other)).length).toBe(1);
  });

  test("a dream does not merge", async () => {
    const dream = await open("dream", { kind: "dream" });
    await expect(merge(dream)).rejects.toMatchObject({ data: { code: "DREAMS_DO_NOT_MERGE" } });
  });

  test("the diff says what was added, changed and removed, and forgets what was put back", async () => {
    const [a, b, c] = [await hire("Ana"), await hire("Ben"), await hire("Cem")];
    const world = await open();
    await t.mutation(api.shop.setLoad, { courier: a.courier, load: 5, world });
    await t.mutation(api.shop.letGo, { courier: b.courier, world });
    await t.mutation(api.shop.setLoad, { courier: c.courier, load: 5, world });
    await t.mutation(api.shop.setLoad, { courier: c.courier, load: 1, world });
    const { order } = await hire("Dee", world);
    await t.mutation(api.shop.cancel, { order, customer: "Mia", world });

    const { changes, effects, counts } = await t.query(api.worlds.review, { world });
    expect(counts).toEqual({ added: 2, changed: 1, removed: 1, held: 1 });
    expect(changes.find(({ op }) => op === "changed")).toMatchObject({ id: a.courier, fields: { load: { from: 1, to: 5 } } });
    expect(changes.find(({ op }) => op === "removed")).toMatchObject({ id: b.courier, doc: { name: "Ben" } });
    expect(effects).toMatchObject([{ kind: "text", label: "Tell Mia their Noodles is cancelled" }]);
  });
});

describe("the outside world", () => {
  test("an effect goes out once, at the merge, and speaks of the merged row", async () => {
    const world = await open();
    const { order } = await hire("Ana", world);
    await t.mutation(api.shop.cancel, { order, customer: "Mia", world });
    await t.settle();
    expect(await outbox()).toEqual([]);

    expect(await merge(world)).toMatchObject({ ok: true, sent: 1 });
    await t.settle();
    const [real] = await t.query(api.shop.orders, {});
    expect(await outbox()).toMatchObject([{ to: "Mia", order: real!._id }]);

    await expect(merge(world)).rejects.toMatchObject({ data: { code: "WORLD_CLOSED" } });
    await t.settle();
    expect(await outbox()).toHaveLength(1);
  });

  test("an effect of a discarded world, or of a world inside it, never goes out", async () => {
    const { order } = await hire("Ana");
    const world = await open();
    const child = await open("child", { from: world });
    await t.mutation(api.shop.cancel, { order, customer: "Mia", world });
    await t.mutation(api.shop.cancel, { order, customer: "Ned", world: child });
    await t.mutation(api.worlds.discard, { id: world });
    await t.settle();
    expect(await outbox()).toEqual([]);
    expect((await t.query(api.worlds.get, { id: child }))?.state).toBe("discarded");
  });

  test("an effect passes through a parent world and still goes out once", async () => {
    const { order } = await hire("Ana");
    const world = await open();
    const child = await open("child", { from: world });
    await t.mutation(api.shop.cancel, { order, customer: "Mia", world: child });
    await merge(child);
    await t.settle();
    expect(await outbox()).toEqual([]);
    await merge(world);
    await t.settle();
    expect(await outbox()).toHaveLength(1);
  });

  test.each(["file", "search", "system table", "other component"] as const)("a world refuses: %s", async (what) => {
    const world = await open();
    await expect(t.mutation(api.lab.refused, { what, world })).rejects.toMatchObject({ data: { code: "NOT_IN_A_WORLD" } });
  });
});

describe("time", () => {
  const dish = async (world?: string) => (await t.query(api.shop.orders, { world } as {}))[0];

  const jobs = () => t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());

  test("jobs run on the world's clock, each at its own moment, and reality does not move", async () => {
    const world = await open("dream", { kind: "dream", clock: 0 });
    await t.mutation(api.shop.place, { dish: "Tea", world });

    expect(await t.mutation(api.worlds.advance, { id: world, to: 15 * MINUTE })).toEqual({ ran: 1, done: true });
    expect(await dish(world)).toMatchObject({ status: "out", placedAt: 0 });
    // The second job was made by the first one, at minute 10. If it were made at minute 15 it would not be due yet.
    expect(await t.mutation(api.worlds.advance, { id: world, to: 20 * MINUTE })).toEqual({ ran: 1, done: true });
    expect(await dish(world)).toMatchObject({ status: "done" });
    expect(await t.query(api.worlds.get, { id: world })).toMatchObject({ clock: 20 * MINUTE });

    await t.settle();
    expect(await dish()).toBeUndefined();
  });

  test("a dream runs the jobs its decision is waiting for, and the decision keeps them", async () => {
    const decision = await open("decision", { clock: 0 });
    await t.mutation(api.shop.place, { dish: "Tea", world: decision });
    const dream = await open("dream", { kind: "dream", from: decision });
    expect(await t.mutation(api.worlds.advance, { id: dream, to: 30 * MINUTE })).toEqual({ ran: 2, done: true });
    expect(await dish(dream)).toMatchObject({ status: "done" });
    expect(await dish(decision)).toMatchObject({ status: "cooking" });
    expect((await t.query(api.worlds.review, { world: decision })).counts.held).toBe(1);
  });

  test("a scheduled action is never run by the world's clock, only by the merge", async () => {
    const { order } = await hire("Ana");
    const world = await open("plan", { clock: 0 });
    await t.mutation(api.shop.remind, { order, customer: "Mia", at: MINUTE, world });
    expect(await t.mutation(api.worlds.advance, { id: world, to: 2 * MINUTE })).toEqual({ ran: 0, done: true });
    await t.settle();
    expect(await outbox()).toEqual([]);
    expect(await merge(world)).toMatchObject({ ok: true, sent: 1 });
    await t.settle();
    expect(await outbox()).toMatchObject([{ to: "Mia" }]);
  });

  test("a job still waiting at the merge runs for real", async () => {
    const world = await open();
    await t.mutation(api.shop.place, { dish: "Tea", world });
    expect(await merge(world)).toMatchObject({ ok: true, sent: 1 });
    await t.settle();
    expect(await dish()).toMatchObject({ status: "done" });
  });

  test("a merged row knows its real job, so it can still cancel it", async () => {
    const world = await open();
    await t.mutation(api.shop.place, { dish: "Tea", world });
    await merge(world);
    await t.mutation(api.shop.cancel, { order: (await dish())!._id, customer: "Mia" });
    expect((await jobs()).filter(({ name }) => name.includes("moveOn")).map(({ state }) => state.kind)).not.toContain("pending");
  });

  test("cancelling a real job in a world cancels it only at the merge", async () => {
    const order = await t.mutation(api.shop.place, { dish: "Tea" });
    const world = await open();
    await t.mutation(api.shop.cancel, { order, customer: "Mia", world });
    expect((await jobs()).map((job) => job.state.kind)).toEqual(["pending"]);
    await merge(world);
    expect((await jobs())[0]!.state.kind).toBe("canceled");
  });
});

describe("staying small and safe", () => {
  test("no history is kept when no world is open, and none is left when the last one closes", async () => {
    const history = () => t.inside((ctx) => ctx.db.query("history").collect());
    const { courier } = await hire("Ana");
    expect(await history()).toEqual([]);

    const world = await open();
    for (const load of [2, 3, 4]) await t.mutation(api.shop.setLoad, { courier, load });
    expect(await history()).toHaveLength(1);

    await t.mutation(api.worlds.discard, { id: world });
    await t.settle();
    expect(await history()).toEqual([]);
    await t.mutation(api.shop.setLoad, { courier, load: 5 });
    expect(await history()).toEqual([]);
  });

  test("writes made side by side both land, and a called function sees them", async () => {
    const { courier } = await hire("Ana");
    const world = await open();
    for (const where of [world, undefined]) {
      expect(await t.mutation(api.lab.together, { courier, world: where })).toMatchObject([{ load: 8, name: "Both" }]);
    }
  });

  test("a made up cursor cannot lead out of the range the app chose", async () => {
    await t.mutation(api.lab.write, { writes: [1, 2, 3].map((a) => ({ op: "insert" as const, item: { a, b: "x", deep: { c: a } } })) });
    const world = await open();
    const read = (a: number, cursor: string | null) =>
      t.query(api.lab.read, {
        index: "by_a_b", bounds: [{ op: "eq", field: "a", value: a }], order: "asc", below: null,
        get: { page: 1, cursor, endCursor: null }, world,
      });
    const theirs = (await read(2, null)).continueCursor;
    await expect(read(1, theirs)).rejects.toThrow("InvalidCursor");
  });

  test("a row the schema does not allow fails in the world, not at the merge", async () => {
    const { courier } = await hire("Ana");
    const world = await open();
    await expect(t.mutation(api.lab.misfit, { courier, world })).rejects.toThrow();
  });
});
