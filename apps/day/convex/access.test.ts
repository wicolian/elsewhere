// @vitest-environment edge-runtime
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { GONE } from "./access";
import schema from "./schema";
import { drawerOf, limiter } from "./limits";
import { app, HOUR, ME, MORNING, refusal, STRANGER } from "./test.setup";
import type { App } from "./test.setup";

let a: App;
beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  a = app();
});
afterEach(() => vi.useRealTimers());

const ANN = { tokenIdentifier: "workos|ann", subject: "ann", name: "Ann" },
  BEN = { tokenIdentifier: "workos|ben", subject: "ben" };
const change = (day: Id<"days">, who: object) => ({
  day,
  title: "Buy milk",
  place: "shop" as const,
  start: 700,
  minutes: 15,
  ...who,
});

describe("who may see and change a day", () => {
  test("your own day answers to you, and tells a stranger no more than a day that never was", async () => {
    const day = await a.ownDay();
    expect((await a.view(day)).day.things.map(({ title }) => title)).toEqual(["Call the bank"]);
    for (const who of [{}, { visitor: STRANGER }, { share: "guess" }]) {
      expect(await refusal(a.view(day, who))).toBe(GONE);
      expect(await refusal(a.t.mutation(api.levers.add, change(day, who)))).toBe(GONE);
      expect(await refusal(a.t.mutation(api.days.forget, { day, ...who }))).toBe(GONE);
      expect(await refusal(a.t.mutation(api.days.share, { day, ...who }))).toBe(GONE);
    }
    expect((await a.view(day)).day.things).toHaveLength(1);
  });

  test("an address that was never a day gets the same answer as a day that is gone", async () => {
    const day = "jn7notaday",
      who = { visitor: ME };
    expect(await refusal(a.t.query(api.days.view, { day, ...who }))).toBe(GONE);
    expect(await refusal(a.t.mutation(api.days.here, { day, ...who }))).toBe(GONE);
    expect(await refusal(a.t.query(api.ask.current, { day, ...who }))).toBe(GONE);
  });

  test("a link lets people look, not touch, until you take it back", async () => {
    const day = await a.ownDay();
    const share = (await a.t.mutation(api.days.share, { day, visitor: ME }))!;
    expect(await a.view(day, { share })).toMatchObject({ owner: false, shared: false });
    expect(await refusal(a.t.mutation(api.levers.add, change(day, { share })))).toMatch(/Only the person/);
    await a.t.mutation(api.days.share, { day, visitor: ME, on: false });
    expect(await refusal(a.view(day, { share }))).toBe(GONE);
  });

  test("anybody can look at a sample day, and only whoever opened it can change it", async () => {
    const day = await a.brokenDay();
    expect((await a.view(day, {})).owner).toBe(false);
    expect(await refusal(a.t.mutation(api.levers.drop, { day, thing: "lunch", visitor: STRANGER }))).toMatch(
      /Only the person/,
    );
  });

  test("a plan only answers for the day it is a copy of", async () => {
    const day = await a.brokenDay(),
      other = await a.ownDay(a.t, STRANGER);
    const { agents } = await a.plans(day);
    const world = agents[0]!.world;
    expect(await refusal(a.t.query(api.days.view, { day: other, visitor: STRANGER, world }))).toBe(GONE);
    expect(
      await refusal(a.t.mutation(api.levers.add, { ...change(other, { visitor: STRANGER }), world })),
    ).toBe(GONE);
    expect(await refusal(a.t.mutation(api.ask.keep, { world, visitor: STRANGER }))).toMatch(
      /Only the person/,
    );
  });

  test("the browser's token and the words of a day never come back out of a view", async () => {
    const day = await a.brokenDay();
    const seen = JSON.stringify([await a.view(day), await a.plans(day)]);
    expect(seen).not.toContain(ME);
  });
});

describe("accounts", () => {
  test("nobody is signed in without a sign-in", async () => {
    expect(await a.t.query(api.account.me, {})).toBeNull();
    expect(await refusal(a.t.mutation(api.account.claim, { visitor: ME }))).toBe("Sign in first.");
    expect(await refusal(a.t.query(api.account.days, {}))).toBe("Sign in first.");
  });

  test("claiming moves the day to the account: it opens on a second device, and no longer with the token", async () => {
    const day = await a.ownDay();
    const { agents } = await a.brokenDay().then(a.plans);
    const ann = a.t.withIdentity(ANN);
    expect(await ann.mutation(api.account.claim, { visitor: ME })).toBe(1);
    expect(await ann.mutation(api.account.claim, { visitor: ME })).toBe(0);

    expect(await a.t.withIdentity(ANN).query(api.days.view, { day })).toMatchObject({ owner: true });
    expect((await ann.query(api.account.days, {})).map((one) => one.day)).toEqual([day]);
    expect(await refusal(a.view(day))).toBe(GONE);
    expect(await refusal(a.t.mutation(api.levers.add, change(day, { visitor: ME })))).toBe(GONE);
    expect(agents).toHaveLength(8);

    // Somebody else who got hold of the old token gets nothing with it.
    const ben = a.t.withIdentity(BEN);
    expect(await ben.mutation(api.account.claim, { visitor: ME })).toBe(0);
    expect(await refusal(ben.query(api.days.view, { day, visitor: ME }))).toBe(GONE);
    expect(await ben.query(api.account.days, {})).toEqual([]);
  });

  test("a claim holds in plans that were open before it", async () => {
    const day = await a.ownDay();
    await a.t.mutation(api.levers.add, {
      day,
      visitor: ME,
      title: "Call the garage",
      place: "home",
      start: 610,
      minutes: 30,
    });
    const world = (await a.plans(day)).agents[0]!.world;
    await a.t.withIdentity(ANN).mutation(api.account.claim, { visitor: ME });
    expect(await refusal(a.view(day, { visitor: ME, world }))).toBe(GONE);
    expect(await a.t.withIdentity(ANN).query(api.days.view, { day, world })).toMatchObject({ owner: true });
  });

  test("people are kept for you alone", async () => {
    const ann = a.t.withIdentity(ANN),
      ben = a.t.withIdentity(BEN);
    const id = await ann.mutation(api.account.savePerson, {
      name: "Dad",
      role: "adult",
      phone: "+44 20 7946 0000",
    });
    expect(await ann.query(api.account.people, {})).toMatchObject([{ id, name: "Dad", saidNo: [] }]);
    expect(await ben.query(api.account.people, {})).toEqual([]);
    expect(await refusal(ben.mutation(api.account.forgetPerson, { id }))).toMatch(/not on your list/);
    expect(await refusal(ben.mutation(api.account.savePerson, { id, name: "Mine", role: "adult" }))).toMatch(
      /not on your list/,
    );
  });

  test("removing an account leaves not one row of it, and nothing else is touched", async () => {
    const ann = a.t.withIdentity(ANN);
    const others = await a.brokenDay();
    const before = await rows();
    for (let i = 0; i < 12; i++) await a.ownDay(ann);
    const { day } = (await ann.query(api.account.days, {}))[0]!;
    await ann.mutation(api.levers.add, {
      day,
      title: "Call the garage",
      place: "home",
      start: 610,
      minutes: 30,
    });
    await ann.mutation(api.ask.start, { day });
    await a.pass(4_000);
    await ann.mutation(api.account.savePerson, { name: "Dad", role: "adult" });
    await ann.mutation(api.account.remove, {});
    await a.pass(6_000);
    expect(await rows()).toEqual(before);
    expect((await a.view(others)).owner).toBe(true);
  });
});

describe("how long a day is kept", () => {
  test("a day without an account goes 48 hours after the last visit, whole", async () => {
    const day = await a.ownDay();
    vi.setSystemTime(MORNING + 40 * HOUR);
    await a.t.mutation(api.days.here, { day, visitor: ME });
    vi.setSystemTime(MORNING + 87 * HOUR);
    await sweep();
    expect((await a.view(day)).owner).toBe(true);
    vi.setSystemTime(MORNING + 89 * HOUR);
    await sweep();
    expect(Object.values(await rows()).every((count) => count === 0)).toBe(true);
  });

  test("a day with an account stays", async () => {
    const day = await a.ownDay();
    const ann = a.t.withIdentity(ANN);
    await ann.mutation(api.account.claim, { visitor: ME });
    vi.setSystemTime(MORNING + 400 * HOUR);
    await sweep();
    expect((await ann.query(api.days.view, { day })).day.things).toHaveLength(1);
  });

  test("a deleted day is gone at once, with everything in it", async () => {
    const day = await a.brokenDay();
    await a.plans(day);
    await a.t.mutation(api.days.forget, { day, visitor: ME });
    expect(await refusal(a.view(day))).toBe(GONE);
    await a.pass(3_000);
    expect(Object.values(await rows()).every((count) => count === 0)).toBe(true);
  });
});

const sweep = async () => {
  await a.t.mutation(internal.sweep.run, {});
  await a.pass(2_000);
};
/** How many rows every table of the app holds. */
const rows = () =>
  a.t.run(async (ctx) => {
    const counts: Record<string, number> = {};
    for (const table of Object.keys(schema.tables))
      counts[table] = (await ctx.db.query(table as "days").collect()).length;
    return counts;
  });

describe("what everybody shares", () => {
  const from = (ip: string) => a.t.withRequestMetadata({ ip });
  const start = (as: Pick<App["t"], "mutation">, visitor: string) =>
    as.mutation(api.days.start, { visitor, sample: "parent" });

  test("one address cannot use up the new days of all the others, whoever it says it is", async () => {
    const theirs = drawerOf("203.0.113.9");
    await a.t.run((ctx) => limiter.limit(ctx, "dayPerAddress", { key: theirs, count: 299 }));
    await start(from("203.0.113.9"), ME);
    expect(await refusal(start(from("203.0.113.9"), STRANGER))).toMatch(/^That is a lot from one place\./);
    await start(from("198.51.100.4"), STRANGER);
  });

  test("nobody is turned away while their address has asks left", async () => {
    const key = drawerOf("203.0.113.9");
    const refused = await a.t.run(async (ctx) => {
      let first: number | null = null;
      for (let nth = 1; nth <= 301 && first === null; nth++)
        if (!(await limiter.limit(ctx, "askPerAddress", { key })).ok) first = nth;
      return first;
    });
    expect(refused).toBe(301);
  });

  test("a new address on the same line is the same address", () => {
    const [one, ...same] = ["2001:db8:0:7::1", "2001:db8:0:7:a:b:c:d", "2001:db8:0:7:ffff::2"].map(drawerOf);
    expect(same).toEqual([one, one]);
    expect(drawerOf("2001:db8:0:8::1")).not.toBe(one);
    expect(drawerOf("2001:db8::1")).toBe(drawerOf("2001:db8::2"));
  });
});
