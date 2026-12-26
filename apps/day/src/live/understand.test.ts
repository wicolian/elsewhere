// What the words of a new day come to in the browser, up to the eight plans that are made of it.
import { originOf, plan, problems, TEMPERS } from "day-rules";
import { expect, test } from "vitest";
import { dayFor } from "../pages/new/examples";
import { blank, understand } from "./understand";

const DAY = `9am standup, dentist 10:30, pitch 11-12 (can't move), lunch with Pip at 12:30, pick up Zuzu from school at 3, train at 5:15pm.`;
/** Who fetches Zuzu, plan by plan, when the dentist moves on top of the pitch. */
function fetching(more: string) {
  const { day } = understand(`${DAY}${more} dentist just moved to 11!`, {
    ...blank(Date.now()),
    minute: 480,
  });
  const pickup = day.things.find(({ start }) => start === 900)!;
  expect(pickup.with).toContain(day.people.find(({ name }) => name === "Zuzu")!.key);
  const pip = day.people.find(({ name }) => name === "Pip")!.key;
  return TEMPERS.filter(({ key }) =>
    plan(day, key).day.things.some(
      (t) => originOf(t.key) === pickup.key && t.state === "on" && t.doer === pip,
    ),
  ).map(({ key }) => key);
}

test("nobody is handed a child who is only there for lunch, unless the words say that they help", () => {
  expect(fetching("")).toEqual([]);
  expect(fetching(" Pip can help.")).toContain("ask");
});

test("bad news without a day asks for the day, and there is a made-up one that it does something to", () => {
  const read = (text: string) => understand(text, { ...blank(Date.now()), minute: 480 });
  for (const trouble of [
    "dentist is moved to 1",
    "My train is late",
    "Leo is sick",
    "Mia has a fever",
    "I have to stay until 7",
  ]) {
    expect(read(trouble).needsMore, trouble).toBe(true);
    const made = read(`${trouble}. ${dayFor(`${trouble}. `, read)}`);
    expect(made.needsMore, trouble).toBe(false);
    expect(problems(made.day), trouble).not.toEqual([]);
  }
  expect(read("9 standup, 11 dentist, lunch with Sam at 1").needsMore).toBe(false);
  // What we did not understand is asked about first.
  expect(read("dentist. My train is late").needsMore).toBe(false);
});
