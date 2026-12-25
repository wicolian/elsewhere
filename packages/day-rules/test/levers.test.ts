import { expect, it } from "vitest";
import { applyShock, LeverError, problems, pull, SAMPLES } from "../src/index.ts";
import type { Day } from "../src/index.ts";

const sample = (key: string) => SAMPLES.find((s) => s.key === key)!;
const PARENT = sample("parent").day,
  FLYING = sample("photographer").day;
const fever = applyShock(
  PARENT,
  sample("parent").shocks.find((s) => s.key === "fever")!,
);
const no = (day: Day, name: string, args: unknown): string => {
  try {
    return `It worked: ${pull(day, name, args).says}`;
  } catch (error) {
    expect(error).toBeInstanceOf(LeverError);
    return (error as LeverError).message;
  }
};

it("refuses nonsense with a sentence that helps", () => {
  expect(no(PARENT, "hand", { thing: "pickup", to: "leo" })).toBe(
    "Leo is a child and can't be in charge of picking up Leo. Ask an adult.",
  );
  expect(no(PARENT, "hand", { thing: "standup", to: "restaurant" })).toBe(
    "The restaurant is a business and can't take over the stand-up. Ask somebody you know.",
  );
  expect(no(PARENT, "hand", { thing: "dentist", to: "jo" })).toBe(
    "Nobody can be at the dentist for you. Move it, or leave it for another day.",
  );
  expect(no(PARENT, "move", { thing: "lunch", start: 480 })).toBe(
    "Lunch with Dad can't move to 8 am, because it is already 8:41 am. Pick a later time.",
  );
  expect(no(PARENT, "move", { thing: "lunch", start: 23 * 60 })).toBe(
    "11 pm is too late to start. Pick 10 pm or earlier.",
  );
  expect(no(PARENT, "move", { thing: "pickup", start: 960 })).toBe(
    "The time of picking up Leo is fixed. Hand it over, or leave it for another day.",
  );
  expect(no(PARENT, "drop", { thing: "pickup" })).toBe(
    "Somebody has to pick up Leo today. Hand it to somebody instead.",
  );
  expect(no(FLYING, "goOnline", { thing: "flight" })).toBe(
    "The flight to Porto can't happen on a screen. Somebody has to be there.",
  );
  expect(no(PARENT, "goOnline", { thing: "lunch" })).toBe(
    "Lunch with Dad can't happen on a screen. Somebody has to be there.",
  );
  expect(no(fever, "split", { thing: "care", at: 625, to: "jo" })).toMatch(
    /^Split looking after Leo between /,
  );
  expect(no(PARENT, "fly", {})).toMatch(/^There is no lever called "fly"\. Use one of these: move, /);
  expect(no(PARENT, "drop", { thing: "picnic" })).toMatch(
    /^There is no thing called "picnic"\. Use one of these: standup, /,
  );
});

it("tells a model how to write the arguments", () => {
  expect(no(PARENT, "move", { thing: "lunch" })).toBe(
    '"start" is not right. The new start. In minutes after midnight: 9:00 is 540, 15:30 is 930.',
  );
  expect(no(PARENT, "shorten", { thing: "lunch", minutes: 5 })).toBe(
    '"minutes" is not right. How long it takes now, in minutes. At least 10.',
  );
  expect(no(PARENT, "drop", { thing: "lunch", why: "rain" })).toBe('"drop" takes thing, and not why.');
});

it("leaves the day it was given alone", () => {
  const before = JSON.stringify(PARENT);
  pull(PARENT, "move", { thing: "lunch", start: 14 * 60 });
  expect(JSON.stringify(PARENT)).toBe(before);
});

it("lets somebody else take a part, and a cancelled flight move to a later one", () => {
  const halves = pull(fever, "split", { thing: "care", at: 14 * 60, to: "dad" });
  expect(halves.says).toBe(
    "You look after Leo from 10:20 am to 2 pm. Dad looks after Leo from 2 pm to 6 pm.",
  );
  const cancelled = applyShock(FLYING, {
    says: "The flight is cancelled.",
    blocks: [],
    add: [],
    move: [],
    stuck: [{ thing: "flight", why: "The flight is cancelled." }],
    travel: null,
  });
  expect(problems(cancelled).some((p) => p.kind === "stuck")).toBe(true);
  expect(
    problems(pull(cancelled, "move", { thing: "flight", start: 9.5 * 60 }).day).some(
      (p) => p.kind === "stuck",
    ),
  ).toBe(false);
});
