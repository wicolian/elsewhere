// @vitest-environment edge-runtime
// Who gets into a team, and what comes out of it.
import { TEAM_WAYS } from "day-rules";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { GONE } from "../access";
import { DAY_LIFE_MS } from "../limits";
import { app, HOUR, ME, MORNING, refusal, STRANGER } from "../test.setup";
import type { App } from "../test.setup";
import { CLOSED } from "./door";
import { NO_TEAM } from "./real";

let a: App;
beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  a = app();
});
afterEach(() => vi.useRealTimers());

describe("a made-up town", () => {
  const open = async (visitor = ME) => {
    const town = await a.t.mutation(api.team.town.open, { visitor });
    await a.t.mutation(api.team.town.here, { town, visitor });
    return town;
  };
  const desk = (town: string) => a.t.query(api.team.plans.desk, { town });
  const view = (town: string, world?: string) =>
    a.t.query(api.team.town.view, { town, ...(world ? { world } : {}) });
  const planned = async (town: string) => {
    for (let i = 0; i < 100 && (await desk(town)).round?.state === "working"; i++) await a.pass(500);
    return (await desk(town)).round!;
  };
  const anaIsOut = { visitor: ME, who: "ana", what: "out" } as const;

  test("one tap makes eight plans that work, one is kept, and only then is anybody asked", async () => {
    const town = await open();
    await a.t.mutation(api.team.town.here, { town, visitor: STRANGER });
    await a.t.mutation(api.team.asks.trouble, { town, ...anaIsOut });
    const { plans } = await planned(town);
    expect(plans.map(({ way, state }) => [way, state])).toEqual(TEAM_WAYS.map((way) => [way, "done"]));
    for (const { world } of plans) expect((await view(town, world)).problems).toEqual([]);
    expect((await view(town)).problems).not.toEqual([]);
    expect((await desk(town)).asks).toEqual([]);

    // Both press at the same moment. One plan counts, and the other visitor hears why theirs does not.
    await a.t.mutation(api.team.plans.keep, { town, visitor: STRANGER, way: "few" });
    expect(await refusal(a.t.mutation(api.team.plans.keep, { town, visitor: ME, way: "even" }))).toMatch(
      /Somebody else has kept/,
    );
    expect((await view(town)).problems).toEqual([]);
    const { asks, news } = await desk(town);
    expect(asks.filter(({ state }) => state === "sent").length).toBeGreaterThan(0);
    expect(news[0]).toMatchObject({ by: 1, says: 'kept "Ask the fewest people".' });

    // A no breaks the day again, and that is never hidden.
    const ask = asks.find(({ waits }) => waits)!;
    await a.t.mutation(api.team.asks.answer, { town, visitor: ME, ask: ask.id, yes: false });
    expect((await view(town)).problems).not.toEqual([]);
    const second = await planned(town);
    expect(second.says).toMatch(/said no\.$/);
    for (const { state, world } of second.plans)
      if (state === "done") expect((await view(town, world)).problems).toEqual([]);
  });

  test("a plan nobody has finished checking can't be kept", async () => {
    const town = await open();
    await a.t.mutation(api.team.asks.trouble, { town, ...anaIsOut });
    expect(await refusal(a.t.mutation(api.team.plans.keep, { town, visitor: ME, way: "few" }))).toMatch(
      /does not work yet/,
    );
    expect((await desk(town)).asks).toEqual([]);
  });

  test("a link opens its own town and no other, and nobody learns the token of a guest", async () => {
    const mine = await open(),
      theirs = await open(STRANGER);
    await a.t.mutation(api.team.asks.trouble, { town: mine, ...anaIsOut });
    const { plans } = await planned(mine);
    expect(await refusal(view(theirs, plans[0]!.world))).toBe(CLOSED);
    expect(await refusal(view("guess"))).toBe(CLOSED);
    expect(await refusal(desk("guess"))).toBe(CLOSED);
    // Being in one town is no way to press something in another.
    expect(await refusal(a.t.mutation(api.team.asks.trouble, { town: theirs, ...anaIsOut }))).toMatch(
      /Come in first/,
    );
    await a.t.mutation(api.team.plans.keep, { town: mine, visitor: ME, way: "few" });
    const ask = (await desk(mine)).asks[0]!.id;
    expect(
      await refusal(a.t.mutation(api.team.asks.answer, { town: theirs, visitor: STRANGER, ask, yes: true })),
    ).toBe("Nobody asked that.");
    const seen = await a.t.query(api.team.town.guests, { town: mine, visitor: STRANGER });
    expect(JSON.stringify(seen)).not.toContain(ME);
    // The day behind a town has no door of its own.
    const day = await a.t.run(async (ctx) => (await ctx.db.query("towns").first())!.day);
    expect(await refusal(a.view(day, { visitor: ME }))).toBe(GONE);
  });

  test("a town goes two days after the last visit, with everything in it", async () => {
    const town = await open();
    await a.t.mutation(api.team.asks.trouble, { town, ...anaIsOut });
    await planned(town);
    vi.setSystemTime(MORNING + DAY_LIFE_MS - HOUR);
    await a.t.mutation(api.team.town.here, { town, visitor: ME });
    const id = await a.t.run(async (ctx) => (await ctx.db.query("towns").first())!._id);
    vi.setSystemTime(MORNING + DAY_LIFE_MS + 1);
    await a.t.mutation(internal.team.sweep.look, { town: id });
    expect((await view(town)).name).toBeTruthy();
    vi.setSystemTime(MORNING + 2 * DAY_LIFE_MS);
    await a.t.mutation(internal.team.sweep.look, { town: id });
    await a.pass(2_000);
    expect(await refusal(view(town))).toBe(CLOSED);
    const left = await a.t.run(async (ctx) => {
      const tables = [
        "towns",
        "townGuests",
        "townRounds",
        "townPlans",
        "townAsks",
        "townNews",
        "days",
        "things",
      ] as const;
      return Promise.all(tables.map(async (table) => (await ctx.db.query(table).collect()).length));
    });
    expect(left).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });
});

describe("a real team", () => {
  const as = (name: string) => a.t.withIdentity({ tokenIdentifier: `workos|${name}`, subject: name });
  /** Ann runs it, Bo is in it, and Cy is in a team of their own. Ann and Bo have something on their day. */
  async function teams() {
    const [ann, bo, cy] = [as("ann"), as("bo"), as("cy")];
    const team = await ann.mutation(api.team.real.create, { name: "Crew", you: "Ann" });
    const { invite } = await ann.query(api.team.real.view, { team });
    await bo.mutation(api.team.real.join, { invite: invite!, you: "Bo" });
    const other = await cy.mutation(api.team.real.create, { name: "Others", you: "Cy" });
    await a.ownDay(ann);
    await a.ownDay(bo, STRANGER);
    return { ann, bo, cy, team, other, invite: invite! };
  }
  const see = (who: ReturnType<typeof as> | App["t"], team: Id<"teams">) =>
    who.query(api.team.real.view, { team });
  const partOf = (seen: Awaited<ReturnType<typeof see>>, name: string) =>
    seen.members.find((one) => one.name === name)!;

  test("somebody else, somebody who was removed and somebody signed out get nothing", async () => {
    const { ann, bo, cy, team, other, invite } = await teams();
    const member = partOf(await see(ann, team), "Bo").id,
      first = partOf(await see(ann, team), "Ann").id;
    const nothing = async (who: ReturnType<typeof as> | App["t"]) => {
      expect(await refusal(see(who, team))).toBe(NO_TEAM);
      for (const doing of [
        who.mutation(api.team.real.show, { team, shows: "titles" }),
        who.mutation(api.team.real.renew, { team, on: true }),
        who.mutation(api.team.real.remove, { team, member: first }),
        who.mutation(api.team.real.promote, { team, member: first }),
        who.mutation(api.team.real.leave, { team }),
      ])
        expect(await refusal(doing)).toBe(NO_TEAM);
    };
    await nothing(cy);
    await nothing(a.t);
    expect(await a.t.query(api.team.real.mine, {})).toEqual([]);
    expect(await refusal(a.t.query(api.team.real.invitation, { invite }))).toBe("Sign in first.");
    expect(await refusal(a.t.mutation(api.team.real.join, { invite, you: "Eve" }))).toBe("Sign in first.");
    // An admin somewhere else has no say here.
    expect(await refusal(cy.mutation(api.team.real.remove, { team: other, member }))).toBe(
      "They are not in this team.",
    );

    await ann.mutation(api.team.real.remove, { team, member });
    await nothing(bo);
    expect(await bo.query(api.team.real.mine, {})).toEqual([]);
    // The link they came with does not bring them back.
    expect(await refusal(bo.mutation(api.team.real.join, { invite, you: "Bo" }))).toBe(NO_TEAM);
    expect((await see(ann, team)).members.map(({ name }) => name)).toEqual(["Ann"]);
  });

  test("busy or free is all the server sends of a day, to an admin too, until its owner says otherwise", async () => {
    const { ann, bo, team } = await teams();
    const seen = await see(ann, team);
    expect(seen.admin).toBe(true);
    expect(partOf(seen, "Bo").day).toEqual([{ from: 600, until: 620 }]);
    expect(JSON.stringify(seen)).not.toMatch(/bank|workos/i);
    await bo.mutation(api.team.real.show, { team, shows: "titles" });
    expect(partOf(await see(ann, team), "Bo").day).toEqual([
      { from: 600, until: 620, title: "Call the bank" },
    ]);
    // Bo is no admin, so the link to pass on is not for them, and neither is the door.
    const forBo = await see(bo, team);
    expect(forBo.invite).toBeNull();
    expect(JSON.stringify(partOf(forBo, "Ann"))).not.toMatch(/bank/i);
    expect(
      await refusal(bo.mutation(api.team.real.remove, { team, member: partOf(forBo, "Ann").id })),
    ).toMatch(/Only an admin/);
  });

  test("leaving takes your day along, the team keeps an admin, and an account that closes leaves too", async () => {
    const { ann, bo, team } = await teams();
    await ann.mutation(api.team.real.leave, { team });
    const seen = await see(bo, team);
    expect(seen.members.map(({ name, role }) => [name, role])).toEqual([["Bo", "admin"]]);
    expect(await refusal(see(ann, team))).toBe(NO_TEAM);
    await a.pass(1_000);
    await bo.mutation(api.account.remove, {});
    await a.pass(1_000);
    expect(await a.t.run(async (ctx) => (await ctx.db.get("teams", team)) ?? "gone")).toBe("gone");
  });
});
