import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { defineSchema, defineTable } from "convex/server";
import { api, components } from "../example/convex/_generated/api.js";
import schema from "../example/convex/schema.js";
import { createElsewhere, type Choice, type Seen } from "../src/client/index.js";
import { internal } from "../src/component/_generated/api.js";
import { MINUTE, start } from "./setup.js";

let t: ReturnType<typeof start>;

beforeEach(() => {
  vi.useFakeTimers();
  t = start();
});
afterEach(() => void vi.useRealTimers());

const open = (
  name = "plan",
  more: { kind?: "decision" | "dream"; from?: string; clock?: number; ttl?: number } = {},
) => t.mutation(api.worlds.open, { name, ...more });
const hire = (name: string, world?: string) =>
  t.mutation(api.shop.hire, { name, zone: 1, dish: "Noodles", world });
const zone = (world?: string) => t.query(api.shop.zone, { zone: 1, world });
const merge = (id: string, settle?: Record<string, Choice>, seen?: Seen[]) =>
  t.mutation(api.worlds.merge, { id, settle, seen });
const refresh = (id: string) => t.mutation(api.worlds.refresh, { id });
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
      clashes: [
        {
          key: `couriers/${b.courier}/load`,
          table: "couriers",
          id: b.courier,
          field: "load",
          base: 1,
          reality: 9,
          world: 5,
          why: "both-changed",
        },
      ],
    });
    await t.settle();
    expect([await zone(), await t.query(api.shop.orders, {})]).toEqual(before);
    expect(await outbox()).toEqual([]);
    expect((await t.query(api.worlds.get, { id: world }))?.state).toBe("open");
  });

  // What each side did to one courier, the clash it makes, and what is left after settling it each way.
  test.each([
    {
      ours: "load",
      theirs: "load",
      key: "/load",
      why: "both-changed",
      world: [{ load: 5 }],
      reality: [{ load: 9 }],
    },
    { ours: "load", theirs: "gone", key: "", why: "removed-in-reality", world: [{ load: 5 }], reality: [] },
    { ours: "gone", theirs: "load", key: "", why: "removed-in-world", world: [], reality: [{ load: 9 }] },
  ] as const)(
    "$why: nothing merges until it is settled, and then it goes the way that was chosen",
    async (one) => {
      for (const choice of ["world", "reality"] as const) {
        t = start();
        const { courier } = await hire("Ana");
        const id = await open();
        const act = (what: "load" | "gone", load: number, world?: string) =>
          what === "gone"
            ? t.mutation(api.shop.letGo, { courier, world })
            : t.mutation(api.shop.setLoad, { courier, load, world });
        await act(one.ours, 5, id);
        await act(one.theirs, 9);

        const clash = { key: `couriers/${courier}${one.key}`, why: one.why };
        expect((await t.query(api.worlds.preview, { id })).clashes).toMatchObject([clash]);
        expect(await merge(id)).toMatchObject({ ok: false, clashes: [clash] });
        expect(await merge(id, { [clash.key]: choice })).toMatchObject({ ok: true });
        expect(await zone()).toMatchObject(one[choice]);
      }
    },
  );

  test("different fields of one row are not a clash", async () => {
    const { courier } = await hire("Ana");
    const world = await open();
    await t.mutation(api.shop.setLoad, { courier, load: 5, world });
    await t.mutation(api.shop.rename, { courier, name: "Anna" });
    expect(await merge(world)).toMatchObject({ ok: true, changed: 1 });
    expect(await zone()).toMatchObject([{ name: "Anna", load: 5 }]);
  });

  test("a number both sides counted on from is a clash, even when they come to the same, and can be added up", async () => {
    const { courier } = await hire("Ana");
    const world = await open();
    await t.mutation(api.shop.addLoad, { courier, world });
    await t.mutation(api.shop.addLoad, { courier });
    const key = `couriers/${courier}/load`;
    expect(await merge(world)).toMatchObject({ clashes: [{ key, base: 1, reality: 2, world: 2 }] });
    expect(await merge(world, { [key]: "both" })).toMatchObject({ ok: true });
    expect(await zone()).toMatchObject([{ load: 3 }]);
  });

  test("an answer to a clash is good for the two values that were on the screen, and for no other", async () => {
    const { courier } = await hire("Ana");
    const world = await open();
    await t.mutation(api.shop.setLoad, { courier, load: 5, world });
    await t.mutation(api.shop.setLoad, { courier, load: 9 });
    const clash = { key: `couriers/${courier}/load`, reality: 9, world: 5 };
    await t.mutation(api.shop.setLoad, { courier, load: 0 });
    const answer = { [clash.key]: "world" } as const;
    expect(await merge(world, answer, [clash])).toMatchObject({ clashes: [{ reality: 0, world: 5 }] });
    expect(await merge(world, answer, [{ ...clash, reality: 0 }])).toMatchObject({ ok: true });
  });

  test("a real job that a world cancelled but that ran in the meantime is a clash", async () => {
    const order = await t.mutation(api.shop.place, { dish: "Tea" });
    const world = await open();
    await t.mutation(api.shop.cancel, { order, customer: "Mia", world });
    await t.settle();
    const { clashes } = await t.query(api.worlds.preview, { id: world });
    const ran = clashes.find(({ why }) => why === "already-ran")!;
    expect(ran).toMatchObject({ table: "_scheduled_functions", reality: "success", world: "canceled" });
    const others = Object.fromEntries(clashes.map(({ key }) => [key, "world"] as const));
    delete others[ran.key];
    expect(await merge(world, others)).toMatchObject({ ok: false, clashes: [ran] });
    expect(await merge(world, { ...others, [ran.key]: "reality" })).toMatchObject({ ok: true });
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
    expect(changes.find(({ op }) => op === "changed")).toMatchObject({
      id: a.courier,
      fields: { load: { from: 1, to: 5 } },
    });
    expect(changes.find(({ op }) => op === "removed")).toMatchObject({ id: b.courier, doc: { name: "Ben" } });
    expect(effects).toMatchObject([{ kind: "text", label: "Tell Mia their Noodles is cancelled" }]);
  });
});

describe("reading a diff", () => {
  test("changes and effects come in the order they were made, whatever table they are in", async () => {
    const [a, b] = [await hire("Ana"), await hire("Ben")];
    const world = await open();
    const later = () => vi.advanceTimersByTime(MINUTE);
    const from = Date.now();
    await t.mutation(api.shop.cancel, { order: b.order, customer: "Mia", world });
    later();
    await t.mutation(api.shop.setLoad, { courier: b.courier, load: 5, world });
    later();
    await t.mutation(api.shop.cancel, { order: a.order, customer: "Ned", world });
    later();
    await t.mutation(api.shop.letGo, { courier: a.courier, world });
    later();
    // Touching a row again does not make it a new change.
    await t.mutation(api.shop.setLoad, { courier: b.courier, load: 6, world });

    const { changes, effects } = await t.query(api.worlds.review, { world });
    expect(changes.map(({ id, madeAt }) => [id, Math.round((madeAt - from) / MINUTE)])).toEqual([
      [b.order, 0],
      [b.courier, 1],
      [a.order, 2],
      [a.courier, 3],
    ]);
    expect(effects.map(({ label, madeAt }) => [label, Math.round((madeAt - from) / MINUTE)])).toEqual([
      ["Tell Mia their Noodles is cancelled", 0],
      ["Tell Ned their Noodles is cancelled", 2],
    ]);
    // The table says which row it is, so this line compiles without a cast.
    expect(changes.flatMap((change) => (change.table === "couriers" ? [change.doc.load] : []))).toEqual([
      6, 1,
    ]);
  });

  test("a scheduled job carries the sentence the app gave it, or the name of its function", async () => {
    const { order } = await hire("Ana");
    const world = await open();
    await t.mutation(api.shop.remind, { order, customer: "Mia", at: Date.now() + MINUTE, world });
    await t.mutation(api.shop.place, { dish: "Tea", world });
    const { effects } = await t.query(api.worlds.review, { world });
    expect(effects.map(({ label }) => label)).toEqual(["Text Mia at closing time", "Run shop:moveOn"]);
  });
});

describe("catching up", () => {
  test("a refreshed world has the news, keeps its own changes, and still knows what clashes", async () => {
    const [a, b] = [await hire("Ana"), await hire("Ben")];
    const world = await open();
    await t.mutation(api.shop.setLoad, { courier: a.courier, load: 5, world });
    await t.mutation(api.shop.setLoad, { courier: b.courier, load: 5, world });
    await t.mutation(api.shop.rename, { courier: a.courier, name: "Anna" });
    await t.mutation(api.shop.setLoad, { courier: b.courier, load: 9 });
    await hire("Cem");
    expect(await zone(world)).toMatchObject([
      { name: "Ana", load: 5 },
      { name: "Ben", load: 5 },
    ]);

    const clash = { key: `couriers/${b.courier}/load`, base: 1, reality: 9, world: 5 };
    expect(await refresh(world)).toMatchObject({ clashes: [clash] });
    const caughtUp = [
      { name: "Cem", load: 1 },
      { name: "Anna", load: 5 },
      { name: "Ben", load: 5 },
    ];
    expect(await zone(world)).toMatchObject(caughtUp);

    // Asking twice does not settle it. Only a merge that says so does.
    expect(await refresh(world)).toMatchObject({ clashes: [clash] });
    expect(await merge(world)).toMatchObject({ ok: false, clashes: [clash] });
    expect(await merge(world, { [clash.key]: "world" })).toMatchObject({ ok: true, changed: 2 });
    expect(await zone()).toMatchObject(caughtUp);
  });

  test("a dream goes on seeing what it saw when its decision catches up", async () => {
    const { courier } = await hire("Ana");
    const decision = await open();
    const dream = await open("dream", { kind: "dream", from: decision });
    await t.mutation(api.shop.setLoad, { courier, load: 9 });
    await refresh(decision);
    await t.tidy();
    expect(await zone(decision)).toMatchObject([{ load: 9 }]);
    expect(await zone(dream)).toMatchObject([{ load: 1 }]);

    // It is one step behind, not cut off: its own refresh brings it along.
    await refresh(dream);
    expect(await zone(dream)).toMatchObject([{ load: 9 }]);
  });

  test("jobs catch up too: new ones come in, cancelled ones go, and what already ran does not run again", async () => {
    const clock = Date.now();
    const place = (dish: string, world: string) => t.mutation(api.shop.place, { dish, world });
    const parent = await open("parent", { clock });
    await place("Tea", parent);
    const child = await open("child", { from: parent });
    await t.mutation(api.worlds.setClock, { id: parent, to: clock + 5 * MINUTE });
    const soup = await place("Soup", parent);
    await refresh(child);
    expect(await t.mutation(api.worlds.advance, { id: child, to: clock + 10 * MINUTE })).toEqual({
      ran: 1,
      done: true,
    });

    await t.mutation(api.shop.cancel, { order: soup, customer: "Mia", world: parent });
    await place("Rice", parent);
    await refresh(child);
    expect(await t.mutation(api.worlds.advance, { id: child, to: clock + 16 * MINUTE })).toEqual({
      ran: 1,
      done: true,
    });
    const orders = await t.query(api.shop.orders, { world: child } as {});
    expect(orders.map(({ dish, status }) => [dish, status])).toEqual([
      ["Tea", "out"],
      ["Soup", "cancelled"],
      ["Rice", "out"],
    ]);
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

  test.each(["file", "search", "system table", "other component"] as const)(
    "a world refuses: %s",
    async (what) => {
      const world = await open();
      await expect(t.mutation(api.lab.refused, { what, world })).rejects.toMatchObject({
        data: { code: "NOT_IN_A_WORLD" },
      });
    },
  );

  test.each(["now", "caught"] as const)(
    "a function made with Convex's own builder is undone when a world calls it: %s",
    async (how) => {
      const world = await open();
      await expect(t.mutation(api.lab.callForgotten, { how, world })).rejects.toMatchObject({
        data: { code: "NOT_IN_A_WORLD" },
      });
      expect(await t.run((ctx) => ctx.db.query("items").collect())).toEqual([]);
    },
  );

  test("as a job it waits for the merge, and does not stop the jobs behind it", async () => {
    const items = () => t.run((ctx) => ctx.db.query("items").collect());
    const world = await open("plan", { clock: 0 });
    await t.mutation(api.lab.callForgotten, { how: "later", world });
    await t.mutation(api.shop.place, { dish: "Tea", world });
    expect(await t.mutation(api.worlds.advance, { id: world, to: 10 * MINUTE })).toEqual({
      ran: 1,
      done: true,
    });
    await t.settle();
    expect(await items()).toEqual([]);
    await merge(world);
    await t.settle();
    expect(await items()).toHaveLength(1);
  });

  test("a world can ask what is real right now, for what must not be old", async () => {
    const { courier } = await hire("Ana");
    const world = await open();
    await t.mutation(api.shop.setLoad, { courier, load: 5, world });
    await t.mutation(api.shop.setLoad, { courier, load: 9 });
    expect(await t.query(api.lab.loads, { courier, world })).toEqual({ here: 5, real: 9 });
    expect(await t.query(api.lab.loads, { courier })).toEqual({ here: 9, real: 9 });
  });
});

describe("files", () => {
  test("a world can show a file", async () => {
    const file = await t.run((ctx) => ctx.storage.store(new Blob(["menu"])));
    const world = await open();
    expect(await t.query(api.lab.fileUrl, { file, world })).toBe(await t.query(api.lab.fileUrl, { file }));
  });
});

describe("time", () => {
  const dish = async (world?: string) => (await t.query(api.shop.orders, { world } as {}))[0];

  const jobs = () => t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());

  test("jobs run on the world's clock, each at its own moment, and reality does not move", async () => {
    const world = await open("dream", { kind: "dream", clock: 0 });
    await t.mutation(api.shop.place, { dish: "Tea", world });

    expect(await t.mutation(api.worlds.advance, { id: world, to: 15 * MINUTE })).toEqual({
      ran: 1,
      done: true,
    });
    expect(await dish(world)).toMatchObject({ status: "out", placedAt: 0 });
    // The second job was made by the first one, at minute 10. If it were made at minute 15 it would not be due yet.
    expect(await t.mutation(api.worlds.advance, { id: world, to: 20 * MINUTE })).toEqual({
      ran: 1,
      done: true,
    });
    expect(await dish(world)).toMatchObject({ status: "done" });
    expect(await t.query(api.worlds.get, { id: world })).toMatchObject({ clock: 20 * MINUTE });

    await t.settle();
    expect(await dish()).toBeUndefined();
  });

  test("a dream runs the jobs its decision is waiting for, and the decision keeps them", async () => {
    const decision = await open("decision", { clock: 0 });
    await t.mutation(api.shop.place, { dish: "Tea", world: decision });
    const dream = await open("dream", { kind: "dream", from: decision });
    expect(await t.mutation(api.worlds.advance, { id: dream, to: 30 * MINUTE })).toEqual({
      ran: 2,
      done: true,
    });
    expect(await dish(dream)).toMatchObject({ status: "done" });
    expect(await dish(decision)).toMatchObject({ status: "cooking" });
    expect((await t.query(api.worlds.review, { world: decision })).counts.held).toBe(1);
  });

  test("a scheduled action is never run by the world's clock, only by the merge", async () => {
    const { order } = await hire("Ana");
    const world = await open("plan", { clock: 0 });
    await t.mutation(api.shop.remind, { order, customer: "Mia", at: MINUTE, world });
    expect(await t.mutation(api.worlds.advance, { id: world, to: 2 * MINUTE })).toEqual({
      ran: 0,
      done: true,
    });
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
    expect(
      (await jobs()).filter(({ name }) => name.includes("moveOn")).map(({ state }) => state.kind),
    ).not.toContain("pending");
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

describe("forgotten worlds", () => {
  const HOUR = 60 * MINUTE;
  const state = async (id: string) => (await t.query(api.worlds.get, { id }))?.state;
  const later = async (hours: number) => {
    vi.advanceTimersByTime(hours * HOUR);
    await t.tidy();
  };

  test("a world is discarded by itself: after a day, or its own ttl, or never", async () => {
    const [usual, short, kept] = [
      await open(),
      await open("short", { ttl: HOUR }),
      await open("kept", { ttl: Infinity }),
    ];
    const states = async () => [await state(usual), await state(short), await state(kept)];
    await later(2);
    expect(await states()).toEqual(["open", "discarded", "open"]);
    await later(23);
    expect(await states()).toEqual(["discarded", "discarded", "open"]);
  });

  test("a refresh starts the time again", async () => {
    const world = await open("plan", { ttl: 3 * HOUR });
    await later(2);
    await refresh(world);
    const { openedAt, asOf } = (await t.query(api.worlds.get, { id: world }))!;
    expect(Math.round((asOf - openedAt) / HOUR)).toBe(2);
    await later(2);
    expect(await state(world)).toBe("open");
    await later(2);
    expect(await state(world)).toBe("discarded");
  });

  test("what became of a world can be asked for a week, and then its row is gone. An open one stays", async () => {
    const [closed, kept] = [await open("closed"), await open("kept", { ttl: Infinity })];
    await t.mutation(api.worlds.discard, { id: closed });
    const forget = () => t.inside((ctx) => ctx.runMutation(internal.sweep.forget, {}));
    await later(6 * 24);
    await forget();
    expect([await state(closed), await state(kept)]).toEqual(["discarded", "open"]);
    await later(2 * 24);
    await forget();
    expect([await state(closed), await state(kept)]).toEqual([undefined, "open"]);
  });

  test("the list is newest first, closed worlds and all", async () => {
    const [first, second, third] = [await open("first"), await open("second"), await open("third")];
    await t.mutation(api.worlds.discard, { id: second });
    expect((await t.query(api.worlds.list, { parent: null })).map(({ id }) => id)).toEqual([
      third,
      second,
      first,
    ]);
  });
});

describe("history by place", () => {
  const add = async (a: number, many = 1) => {
    const insert = { op: "insert" as const, item: { a, b: null, deep: { c: 0 } } };
    return (await t.mutation(api.lab.write, { writes: Array(many).fill(insert) })).map((row) => row!._id);
  };
  type Ids = Awaited<ReturnType<typeof add>>;
  const move = (ids: Ids, a: number) =>
    t.mutation(api.lab.write, { writes: ids.map((id) => ({ op: "patch" as const, id, a })) });
  const look = (a: number[], ids: Ids, world?: string) => t.query(api.lab.look, { a, ids, world });

  test("a row that moved on twice is still where a world left it, by index and by id", async () => {
    const ids = await add(1);
    const first = await open("first");
    await move(ids, 2);
    const second = await open("second");
    await move(ids, 3);

    for (const [world, at] of [
      [first, 1],
      [second, 2],
      [undefined, 3],
    ] as const) {
      for (const a of [1, 2, 3])
        expect(await look([a], ids, world)).toEqual({ count: [a === at ? 1 : 0], a: [at] });
    }
  });

  test("a function can go through many rows and several places", async () => {
    const ids = await add(1, 20);
    const world = await open();
    await move(ids, 2);
    const ones = ids.map(() => 1);
    expect(await look([], ids, world)).toEqual({ count: [], a: ones });
    expect(await look([7, 1, 2], ids, world)).toEqual({ count: [0, 20, 0], a: ones });
  });

  test("a world that opened before the app had an index can still be read by it", async () => {
    const ids = await add(1);
    const { items } = schema.tables;
    const before = createElsewhere(
      components.elsewhere,
      defineSchema({ items: defineTable(items.validator) }),
    );
    const move = before.mutation({ args: {}, handler: (ctx) => ctx.db.patch("items", ids[0]!, { a: 2 }) });
    const world = await t.mutation((ctx) => before.worlds.open(ctx, { name: "early" }));
    await t.mutation((ctx) =>
      (move as unknown as { _handler: (ctx: object, args: object) => Promise<void> })._handler(ctx, {}),
    );

    expect(await look([1, 2], ids, world)).toEqual({ count: [1, 0], a: [1] });
    expect(await look([1, 2], ids)).toEqual({ count: [0, 1], a: [2] });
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

  test("a world from before we noted how far back it looks still finds its past, until it closes", async () => {
    const { courier } = await hire("Ana");
    const old = await open("old");
    await t.inside(async (ctx) => {
      const { _id } = (await ctx.db.query("worlds").first())!;
      await ctx.db.patch("worlds", _id, { since: undefined });
    });
    await t.mutation(api.shop.setLoad, { courier, load: 2 });
    const [next, last] = [await open("next"), await open("last")];
    await t.mutation(api.shop.setLoad, { courier, load: 3 });
    await t.mutation(api.worlds.discard, { id: next });
    await t.mutation(api.worlds.discard, { id: last });
    await t.tidy();
    expect(await zone(old)).toMatchObject([{ load: 1 }]);

    await t.mutation(api.worlds.discard, { id: old });
    await t.tidy();
    expect(await t.inside((ctx) => ctx.db.query("history").first())).toBeNull();
  });

  test("a row near Convex's limit of 1 MB can change on both sides, and leaves nothing behind", async () => {
    const { courier } = await hire("A".repeat(900_000));
    const world = await open();
    await t.mutation(api.shop.setLoad, { courier, load: 5, world });
    await t.mutation(api.shop.rename, { courier, name: "B".repeat(900_000) });
    expect((await zone(world)).map(({ name, load }) => [name.length, name[0], load])).toEqual([
      [900_000, "A", 5],
    ]);
    expect(await merge(world)).toMatchObject({ ok: true });
    expect((await zone()).map(({ name, load }) => [name.length, name[0], load])).toEqual([[900_000, "B", 5]]);
    await t.settle();
    const left = await t.inside(async (ctx) =>
      Promise.all((["history", "overlay", "pieces"] as const).map((table) => ctx.db.query(table).first())),
    );
    expect(left).toEqual([null, null, null]);
  });

  test("hundreds of rows changed by one function are still where a world left them", async () => {
    const [first] = await t.mutation(api.lab.write, {
      writes: Array.from({ length: 300 }, () => ({
        op: "insert" as const,
        item: { a: 1, b: "x", deep: { c: 1 } },
      })),
    });
    const world = await open();
    const all = await t.run((ctx) => ctx.db.query("items").collect());
    await t.mutation(api.lab.write, {
      writes: all.map(({ _id }) => ({ op: "patch" as const, id: _id, a: 2 })),
    });
    const look = { a: [1, 2], ids: [first!._id] };
    expect(await t.query(api.lab.look, look)).toEqual({ count: [0, 300], a: [2] });
    expect(await t.query(api.lab.look, { ...look, world })).toEqual({ count: [300, 0], a: [1] });
  });

  test("writes made side by side both land, and a called function sees them", async () => {
    const { courier } = await hire("Ana");
    const world = await open();
    for (const where of [world, undefined]) {
      expect(await t.mutation(api.lab.together, { courier, world: where })).toMatchObject([
        { load: 8, name: "Both" },
      ]);
    }
  });

  test("a made up cursor cannot lead out of the range the app chose", async () => {
    await t.mutation(api.lab.write, {
      writes: [1, 2, 3].map((a) => ({ op: "insert" as const, item: { a, b: "x", deep: { c: a } } })),
    });
    const world = await open();
    const read = (a: number, cursor: string | null) =>
      t.query(api.lab.read, {
        index: "by_a_b",
        bounds: [{ op: "eq", field: "a", value: a }],
        order: "asc",
        below: null,
        get: { page: 1, cursor, endCursor: null },
        world,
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
