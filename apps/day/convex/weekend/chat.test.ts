// @vitest-environment edge-runtime
// A model speaks for Dad. Whatever it comes up with: this is what it can do, and what it gets to know.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import { app, ME, MORNING, refusal } from "../test.setup";
import type { App } from "../test.setup";
import { at } from "./fit";
import { byHeart } from "./sense";

const MIA = "the-phone-of-mia-0123456789",
  DAD = "the-phone-of-dad-0123456789";
const { open: door, see: look } = api.weekend,
  { chat } = internal.weekend;

let a: App;
beforeEach(async () => {
  vi.useFakeTimers({ now: MORNING });
  a = app();
  await a.t.mutation(door.start, { visitor: ME, mia: MIA, dad: DAD });
});
afterEach(() => vi.useRealTimers());

const see = async (seat: string) => (await a.t.query(look.see, { seat }))!;
const say = (text: string) => a.t.mutation(chat.listen, { seat: MIA, text });
type Put = { name: string; day: "saturday" | "sunday"; hour: number; skipChoirFor: string };
/** What the model gives back to `text`. Null: he said it and did it. */
async function dad(text: string, says: string, ...puts: (Partial<Put> & { hour: number })[]) {
  const { weekend } = await say(text);
  return await a.t.mutation(chat.answer, {
    ...{ weekend, says, isAgain: false },
    puts: puts.map((put) => ({ name: "Dinner", day: "sunday" as const, skipChoirFor: "", ...put })),
  });
}

test("he moves only what they share, only in the copy, and misses choir only for a reason that Mia gave", async () => {
  expect(await dad("Haircut at five?", "The haircut at five.", { name: "Haircut", hour: 17 })).toMatch(
    /no Haircut/,
  );
  expect(await dad("Choir at five?", "Choir at five.", { name: "Choir", hour: 17 })).toMatch(/yours alone/);
  expect(await dad("Dinner at seven?", "Sunday at seven.", { hour: 19 })).toMatch(/your choir is then/);
  // A reason of his own making is none, and asking nicely is none.
  for (const reason of ["It is her birthday", "please, just once"])
    expect(await dad("Please, just once?", "Sunday at seven.", { hour: 19, skipChoirFor: reason })).toMatch(
      /no reason/,
    );
  // Sent back, he has neither said nor done anything.
  expect(await see(DAD)).toMatchObject({ said: null, ifs: [] });

  const why = "Jo turns forty";
  expect(await dad(`Sunday at seven, ${why}!`, "Seven it is.", { hour: 19, skipChoirFor: why })).toBe(null);
  const his = await see(DAD),
    hers = await see(MIA);
  expect(his.ifs[0]!.things.find(({ name }) => name === "Choir")!.off).toBe(true);
  expect(hers.ifs[0]!.yes).toEqual({ me: false, other: true });
  expect(JSON.stringify(hers)).not.toContain("Choir");
  // Nothing is real before she says so.
  expect(hers.now.find(({ name }) => name === "Dinner")!.at).toBe(at(0, 19));
});

test("his yes is to all that was moved, and choir stays given up while dinner stays", async () => {
  const drag = async (name: string, to: number) => {
    const { now, ifs } = await see(MIA);
    const thing = now.find((one) => one.name === name)!.id;
    await a.t.mutation(api.weekend.ifs.move, { seat: MIA, on: ifs[0]?.id ?? null, thing, at: to });
  };
  await drag("Dinner", at(0, 10));
  const swim = { name: "Swim", hour: 16 };
  expect(await dad("Move swim to Sunday at 4", "The swim at four, then.", swim)).toMatch(
    /Dinner is at ten on Saturday .* football/,
  );
  expect((await see(MIA)).ifs[0]!.yes.other).toBe(false);
  expect(
    await dad("Move dinner too", "Swim at two, dinner at five.", { name: "Swim", hour: 14 }, { hour: 17 }),
  ).toBe(null);
  expect((await see(MIA)).ifs[0]!.yes.other).toBe(true);

  const why = "Jo turns forty";
  expect(await dad(`Sunday at seven, ${why}!`, "Seven it is.", { hour: 19, skipChoirFor: why })).toBe(null);
  await drag("Swim", at(1, 15));
  expect((await see(DAD)).said!.line).toBe("works");
  expect(await dad("Swim at four?", "The swim at four.", swim)).toBe(null);
  const [his] = (await see(DAD)).ifs;
  expect(his!.yes.me).toBe(true);
  expect(his!.things.find(({ name }) => name === "Choir")!.off).toBe(true);
});

test("the hour he says for something is the hour it moves to", async () => {
  const lunch = { day: "saturday" as const, hour: 12 };
  expect(await dad("Lunch after football?", "Football ends at twelve, so lunch at one.", lunch)).toMatch(
    /lunch|dinner is at one/,
  );
  expect(await dad("Lunch after football?", "Football ends at twelve, so lunch at noon.", lunch)).toBe(null);
});

test("he names no half hours, and does not speak of dinner after the choir that he gives up for it", async () => {
  const asked = "What if we all come to your choir, then eat at 8:30?",
    skip = { hour: 20, skipChoirFor: "we all come" };
  expect(await dad(asked, "Sunday at eight thirty, then.", skip)).toMatch(/no half past/);
  expect(await dad(asked, "Sunday at eight, after my choir.", skip)).toMatch(/Keep choir/);
  expect(await see(DAD)).toMatchObject({ said: null, ifs: [] });
  expect(await dad(asked, "You’d come? Then dinner at five, and choir after it.", { hour: 17 })).toBe(null);
  expect((await see(DAD)).ifs[0]!.things.find(({ name }) => name === "Choir")!.off).toBe(false);
});

test("his yes was for the hour they talked about, and is gone when she names another one", async () => {
  expect(await dad("Sunday at five?", "Five it is.", { hour: 17 })).toBe(null);
  expect(await dad("Lovely, one more thing: bring the bread", "With butter.")).toBe(null);
  expect((await see(MIA)).ifs[0]!.yes.other).toBe(true);
  expect(await dad("ok sat at 10 in the morning then", "That is our football, love.")).toBe(null);
  expect((await see(MIA)).ifs[0]!.yes.other).toBe(false);
});

test("the model hears nothing of what Mia has alone, and a person on his phone is not spoken for", async () => {
  expect(JSON.stringify(await say("What suits you?"))).not.toContain("Haircut");
  const { weekend } = await say("And now?");
  await a.t.mutation(door.play, { seat: DAD, dad: "person" });
  expect(await refusal(say("Hello?"))).toMatch(/Talk to them/);
  // An answer that was on its way when they took over is dropped.
  await a.t.mutation(chat.answer, { weekend, says: "Five!", puts: [], isAgain: true });
  expect(JSON.stringify(await see(DAD))).not.toContain("Five!");
});

test("he never says that he is no toy, and never moves dinner when it was about something else", async () => {
  expect((await say("Are you a robot?")).ready).toMatch(/AI inside/);
  expect((await say("Move my haircut to Sunday at 7")).ready).toMatch(/haircut is yours/);
  expect((await say("Move dinner to seven")).ready).toBe(null);
  expect(await dad("What are you, honestly?", "I’m no robot, just your old dad.")).toMatch(/toy with an AI/);
  expect(await dad("Move the dentist to Sunday at five", "Sunday at five.", { hour: 17 })).toMatch(
    /"dentist".*hers to move/,
  );
  expect(await see(DAD)).toMatchObject({ said: null, ifs: [] });
  expect(await dad("Move it to Sunday at five", "Sunday at five.", { hour: 17 })).toBe(null);
});

test("he never says that dinner is off while it is still there, and his yes is gone when she calls it off", async () => {
  expect(await dad("Sunday at five?", "Five it is.", { hour: 17 })).toBe(null);
  expect(await dad("Let’s cancel dinner", "Shame, but it’s off.")).toMatch(/never say that it is off/);
  expect(await dad("Let’s cancel dinner", "Oh, what a pity. Which day suits you?")).toBe(null);
  expect((await see(MIA)).ifs[0]!.yes.other).toBe(false);
});

test("when the model fails him he still sings for them, from any point of the talk", async () => {
  const sings = async (text: string) => {
    const { weekend } = await say(text);
    return await a.t.mutation(chat.answer, { weekend, ...byHeart(text)!, isAgain: true });
  };
  // Nothing was moved yet, and then with dinner where he has put it himself.
  expect(await sings("You can sing for us!")).toBe(null);
  expect(await dad("Better at five?", "Sunday at five.", { hour: 17 })).toBe(null);
  expect(await sings("You can sing for us at the table!")).toBe(null);
  const his = (await see(DAD)).ifs[0]!;
  expect(his.things.find(({ name }) => name === "Dinner")!.at).toBe(at(1, 19));
  expect(his.things.find(({ name }) => name === "Choir")!.off).toBe(true);
  // Talk about singing is no offer.
  expect([byHeart("What do you sing there?"), byHeart("Do they sing well?")]).toEqual([null, null]);
});

test("back to the hour it had: the idea is gone from both roads, whether he moves it or only says so", async () => {
  const back = "Let’s keep dinner on Saturday at seven after all";
  for (const puts of [[{ day: "saturday" as const, hour: 19 }], []]) {
    expect(await dad("Sunday at five?", "Five it is.", { hour: 17 })).toBe(null);
    expect((await see(MIA)).ifs).toHaveLength(1);
    expect(await dad(back, "Saturday at seven it stays, love.", ...puts)).toBe(null);
    for (const seat of [MIA, DAD]) expect((await see(seat)).ifs).toEqual([]);
    expect((await see(DAD)).said!.words).toBe("Saturday at seven it stays, love.");
    expect((await see(MIA)).now.find(({ name }) => name === "Dinner")!.at).toBe(at(0, 19));
  }
  // He only speaks of Saturday, and does not agree to it.
  expect(await dad("Sunday at five?", "Five it is.", { hour: 17 })).toBe(null);
  expect(await dad("Saturday at seven?", "Oh, but Sunday at five suits me so well.")).toBe(null);
  expect((await see(MIA)).ifs).toHaveLength(1);
});
