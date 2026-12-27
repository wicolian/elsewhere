// @vitest-environment edge-runtime
// Who sees what in a shared weekend, and whose yes makes it real.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import { DAY_LIFE_MS, IF_LIFE_MS } from "../limits";
import { app, ME, MORNING, refusal, STRANGER } from "../test.setup";
import type { App } from "../test.setup";
import { JUST_MOVED } from "./door";
import { at, FIVE } from "./fit";
import { SILENT_MS, USED } from "./open";

const MIA = "the-phone-of-mia-0123456789",
  DAD = "the-phone-of-dad-0123456789",
  THIRD = "one-more-phone-0123456789";
const { open: door, ifs, see: look } = api.weekend;

let a: App;
/** Every single answer each phone got, refusals too. */
let heard: Record<string, string>;
beforeEach(async () => {
  vi.useFakeTimers({ now: MORNING });
  a = app();
  heard = { [MIA]: "", [DAD]: "" };
  await a.t.mutation(door.start, { visitor: ME, mia: MIA, dad: DAD });
});
afterEach(() => vi.useRealTimers());

async function see(seat: string) {
  const seen = await a.t.query(look.see, { seat });
  heard[seat] += JSON.stringify([seen, await a.t.query(look.hands, { seat })]);
  return seen!;
}
const both = async () => [await see(MIA), await see(DAD)] as const;
/** What a phone gets back when it presses something. */
async function press<Answer>(seat: string, doing: Promise<Answer>): Promise<Answer> {
  try {
    const answer = await doing;
    heard[seat] += JSON.stringify(answer ?? null);
    return answer;
  } catch (error) {
    heard[seat] += String((error as { data?: unknown }).data ?? error);
    throw error;
  }
}
const idOf = async (seat: string, name: string) => (await see(seat)).now.find((one) => one.name === name)!.id;
const hourOf = async (seat: string, name: string) =>
  (await see(seat)).now.find((one) => one.name === name)?.at;
async function drag(seat: string, name: string, to: number, on: "new" | "open" = "new") {
  const thing = await idOf(seat, name);
  const one = on === "open" ? (await see(seat)).ifs[0]!.id : null;
  return (await press(seat, a.t.mutation(ifs.move, { seat, on: one, thing, at: to })))!;
}
async function answer(seat: string, how: "show" | "yes", skip = false, which = 0) {
  const one = (await see(seat)).ifs[which]!;
  return await press(seat, a.t.mutation(ifs[how], { seat, on: one.id, picture: one.picture, skip }));
}
const takeOver = () => a.t.mutation(door.play, { seat: DAD, dad: "person" });

const SUNDAY_7 = at(1, 19),
  SATURDAY_7 = at(0, 19);

describe("with somebody on Dad's phone", () => {
  beforeEach(takeOver);

  test("what only Dad knows never reaches Mia's phone, in any answer, and hers never reaches his", async () => {
    const choir = await idOf(DAD, "Choir"),
      haircut = await idOf(MIA, "Haircut");
    // She tries it on his choir, and it is hers alone until she shows it.
    const on = await drag(MIA, "Dinner", SUNDAY_7);
    expect((await both())[1].ifs).toEqual([]);
    expect((await see(MIA)).ifs[0]!.busy).toBe(null);
    const dinner = await idOf(MIA, "Dinner");
    await a.t.mutation(ifs.hold, { seat: MIA, tab: "t", on, held: { thing: dinner, x: 0.5, y: 0.5 } });
    expect(await a.t.query(api.weekend.see.hands, { seat: DAD })).toEqual([]);
    await answer(MIA, "show");
    // Not even that there is something, before he has it in front of him.
    expect((await see(MIA)).ifs[0]!.busy).toBe(null);
    await press(DAD, a.t.mutation(ifs.look, { seat: DAD, on }));
    const [hers, his] = await both();
    expect(hers.ifs[0]!.busy).toBe("Dad");
    expect(his.ifs[0]!.things.map(({ name }) => name)).toContain("Choir");
    // Somebody who knows its id, or guesses it, learns nothing either.
    for (const thing of [choir, haircut]) {
      const [stranger, owner] = thing === choir ? [MIA, DAD] : [DAD, MIA];
      const moving = { on: null, thing, at: FIVE };
      expect(await refusal(press(stranger, a.t.mutation(ifs.move, { seat: stranger, ...moving })))).toMatch(
        /not in this weekend/,
      );
      expect(await refusal(a.t.mutation(ifs.move, { seat: owner, ...moving }))).toMatch(/fixed hour/);
    }
    await a.t.mutation(ifs.hold, { seat: DAD, tab: "t", on, held: { thing: choir, x: 0.5, y: 0.5 } });
    await both();
    // He says yes and skips it. That rides along in the same step, and she still hears nothing of it.
    expect(await refusal(answer(DAD, "yes"))).toMatch(/You have choir then/);
    expect(await answer(DAD, "yes", true)).toEqual({ isReal: true });
    expect((await see(DAD)).last!.skipped).toEqual(["Choir"]);
    expect((await see(DAD)).now.find(({ name }) => name === "Choir")!.off).toBe(true);
    await press(MIA, a.t.mutation(ifs.undo, { seat: MIA, on }));
    expect((await see(DAD)).now.find(({ name }) => name === "Choir")!.off).toBe(false);
    await both();
    expect(heard[MIA]).toContain("Dinner");
    expect(heard[MIA]).not.toMatch(new RegExp(`choir|stage|${choir}`, "i"));
    expect(heard[DAD]).not.toMatch(new RegExp(`haircut|salon|${haircut}`, "i"));
  });

  test("it is real when both said yes to the same picture, with what became real meanwhile", async () => {
    await drag(MIA, "Dinner", SUNDAY_7);
    await answer(MIA, "show");
    const old = (await see(DAD)).ifs[0]!;
    await drag(DAD, "Dinner", FIVE, "open");
    // Neither his yes to what was there before nor hers counts for what is there now.
    expect(
      await refusal(a.t.mutation(ifs.yes, { seat: DAD, on: old.id, picture: old.picture, skip: true })),
    ).toBe(JUST_MOVED);
    expect((await see(MIA)).ifs[0]!.yes).toEqual({ me: false, other: false });
    expect(await answer(DAD, "yes")).toEqual({ isReal: false });
    expect(await hourOf(MIA, "Dinner")).toBe(SATURDAY_7);
    await a.pass(12_000);
    expect((await see(MIA)).ifs[0]!.things.map(({ name }) => name)).toContain("Cake");
    expect(await answer(MIA, "yes")).toEqual({ isReal: true });
    for (const phone of await both()) {
      expect(phone.now.find(({ name }) => name === "Dinner")!.at).toBe(FIVE);
      expect(phone.now.map(({ name }) => name)).toContain("Cake");
      expect(phone.ifs).toEqual([]);
    }
  });

  test("the second of two what ifs says what became real meanwhile, and both can still choose it", async () => {
    await drag(MIA, "Dinner", FIVE);
    await answer(MIA, "show");
    await drag(DAD, "Dinner", at(0, 17));
    await answer(DAD, "show");
    const ofDad = (one: { by: string }) => one.by === "dad";
    await answer(
      DAD,
      "yes",
      false,
      (await see(DAD)).ifs.findIndex((one) => !ofDad(one)),
    );
    const [mine] = (await see(MIA)).ifs;
    expect(mine).toMatchObject({ by: "dad", inWay: [await idOf(MIA, "Dinner")], yes: { other: false } });
    // His yes was to moving it away from Saturday evening, where it is not any more.
    expect(await answer(MIA, "yes")).toEqual({ isReal: false });
    expect(await answer(DAD, "yes")).toEqual({ isReal: true });
    expect(await hourOf(MIA, "Dinner")).toBe(at(0, 17));
  });

  test("a link opens one side once, and nobody can make one for somebody else", async () => {
    const link = await a.t.mutation(door.link, { seat: DAD });
    await a.t.mutation(door.come, { link, seat: THIRD });
    await a.t.mutation(door.come, { link, seat: THIRD });
    expect((await a.t.query(look.see, { seat: THIRD }))!.me).toBe("dad");
    expect(await refusal(a.t.mutation(door.come, { link, seat: STRANGER }))).toBe(USED);
    expect(await a.t.query(look.see, { seat: STRANGER })).toBe(null);
    const hers = await a.t.mutation(door.link, { seat: MIA });
    await a.t.mutation(door.come, { link: hers, seat: STRANGER });
    expect((await a.t.query(look.see, { seat: STRANGER }))!.me).toBe("mia");
    expect(await refusal(a.t.mutation(door.play, { seat: MIA, dad: "played" }))).toMatch(/Only Dad/);
  });

  test("a what if runs out, and a weekend goes with all that was in it", async () => {
    const on = await drag(MIA, "Dinner", FIVE);
    await answer(MIA, "show");
    vi.setSystemTime(MORNING + IF_LIFE_MS + 1);
    await a.t.mutation(internal.weekend.ifs.runOut, { on });
    expect((await see(DAD)).last!.state).toBe("over");
    expect(await hourOf(MIA, "Dinner")).toBe(SATURDAY_7);
    const weekend = await a.t.run(async (ctx) => (await ctx.db.query("weekends").first())!._id);
    vi.setSystemTime(MORNING + 2 * DAY_LIFE_MS);
    await a.t.mutation(internal.weekend.open.sweep, { weekend });
    expect(await a.t.query(look.see, { seat: MIA })).toBe(null);
    const left = await a.t.run(async (ctx) => {
      const tables = ["weekends", "weekendSeats", "weekendThings", "weekendIfs"] as const;
      return Promise.all(tables.map(async (table) => (await ctx.db.query(table).collect()).length));
    });
    expect(left).toEqual([0, 0, 0, 0]);
  });
});

test("our Dad says why it does not work and takes it to five, and only Mia makes it real", async () => {
  await drag(MIA, "Dinner", SUNDAY_7);
  expect((await see(DAD)).said!.line).toBe("choir");
  await a.pass(6_000);
  const [hers, his] = await both();
  expect(his.said!.line).toBe("moved");
  expect(hers.ifs[0]).toMatchObject({ moved: [{ now: FIVE }], yes: { me: false, other: true } });
  expect(hers.said).toBe(null);
  expect(await hourOf(MIA, "Dinner")).toBe(SATURDAY_7);
  expect(await answer(MIA, "yes")).toEqual({ isReal: true });
  expect((await see(DAD)).said!.line).toBe("done");
  expect(await hourOf(DAD, "Dinner")).toBe(FIVE);
});

test("our Dad says yes to all that was moved, and not only to what was moved last", async () => {
  await drag(MIA, "Dinner", at(0, 10));
  expect((await see(DAD)).said!.line).toBe("football");
  // The swim is fine there, and dinner is still in the middle of football.
  await drag(MIA, "Swim", at(1, 14), "open");
  expect((await see(DAD)).said!.line).toBe("football");
  expect((await see(MIA)).ifs[0]!.yes.other).toBe(false);
  // While he explains that it is choir, something else moves. He still takes dinner to five, and not what moved last.
  await drag(MIA, "Dinner", SUNDAY_7, "open");
  await drag(MIA, "Football", at(0, 12), "open");
  expect((await see(MIA)).ifs[0]!.yes.other).toBe(false);
  await a.pass(8_000);
  const [open] = (await see(MIA)).ifs;
  expect(open!.yes.other).toBe(true);
  expect(open!.things.find(({ name }) => name === "Dinner")!.at).toBe(FIVE);
});

test("an idea that ends where it began takes nothing from what is real", async () => {
  await drag(MIA, "Dinner", FIVE);
  await answer(MIA, "yes");
  await drag(MIA, "Swim", at(1, 9));
  await press(MIA, a.t.mutation(ifs.end, { seat: MIA, on: (await see(MIA)).ifs[0]!.id }));
  expect((await see(MIA)).last).toMatchObject({ state: "real", canUndo: true });
  // Dad takes it from his choir to five, where it is already.
  await drag(MIA, "Dinner", SUNDAY_7);
  await a.pass(6_000);
  expect((await see(MIA)).ifs).toEqual([]);
  expect((await see(MIA)).last).toMatchObject({ state: "real", canUndo: true });
});

test("a way is for what is stuck, and undoing the last of two leaves the first", async () => {
  // Dinner stands on her haircut, and it is the swim that moved last.
  await drag(MIA, "Dinner", at(0, 14));
  await drag(MIA, "Swim", at(1, 16), "open");
  const [open] = (await see(MIA)).ifs;
  await press(MIA, a.t.mutation(ifs.way, { seat: MIA, on: open!.id }));
  const hours = (await see(MIA)).ifs[0]!.things;
  expect(hours.find(({ name }) => name === "Swim")!.at).toBe(at(1, 16));
  expect(hours.find(({ name }) => name === "Dinner")!.at).not.toBe(at(0, 14));
  await press(MIA, a.t.mutation(ifs.end, { seat: MIA, on: open!.id }));

  await drag(MIA, "Dinner", FIVE);
  await answer(MIA, "yes");
  await drag(MIA, "Dinner", at(1, 16));
  await answer(MIA, "yes");
  await press(MIA, a.t.mutation(ifs.undo, { seat: MIA, on: (await see(MIA)).last!.id }));
  expect(await hourOf(MIA, "Dinner")).toBe(FIVE);
  expect((await see(MIA)).last).toMatchObject({ state: "real", canUndo: true, moved: [{ now: FIVE }] });
});

test("Dad is whose phone is here, and never somebody's who has left", async () => {
  const isWith = async () => {
    const { dad, isDadHere, phones } = await see(DAD);
    return dad === "played" ? "ours" : isDadHere ? "here" : phones > 1 ? "phone" : "nobody";
  };
  const here = () => a.t.mutation(door.here, { seat: THIRD });
  await a.t.mutation(door.come, { link: await a.t.mutation(door.link, { seat: DAD }), seat: THIRD });
  await a.pass(SILENT_MS - 1_000, 1_000);
  await here();
  await a.pass(SILENT_MS - 1_000, 1_000);
  expect(await isWith()).toBe("phone");
  await a.pass(2_000);
  expect(await isWith()).toBe("ours");
  await here();
  expect(await isWith()).toBe("phone");
  // Its page is closed, which is sooner than silence. Opened again at once, it has never been away.
  await a.t.mutation(door.leave, { seat: THIRD });
  await here();
  await a.pass(5_000);
  expect(await isWith()).toBe("phone");
  await a.t.mutation(door.leave, { seat: THIRD });
  await a.pass(5_000);
  expect(await isWith()).toBe("ours");
  // Somebody has decided meanwhile, so the phone does not take him back by itself.
  await a.t.mutation(door.play, { seat: DAD, dad: "person", isHere: true });
  await here();
  await a.pass(2 * SILENT_MS, 1_000);
  expect(await isWith()).toBe("here");
});
