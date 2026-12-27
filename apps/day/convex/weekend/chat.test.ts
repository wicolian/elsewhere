// @vitest-environment edge-runtime
// A model speaks for Dad. Whatever it comes up with: this is what it can do, and what it gets to know.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import { app, ME, MORNING, refusal } from "../test.setup";
import type { App } from "../test.setup";
import { at } from "./fit";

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
