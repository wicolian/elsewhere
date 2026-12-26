// What the browser says while somebody types is read once more on the way to their day, by somebody who knows more. So it may
// know less than that day, and never more.
import { nameThing, problems } from "day-rules";
import { expect, test } from "vitest";
import { blank, understand } from "./understand";

const at8 = (text: string) => understand(text, { ...blank(Date.now()), minute: 480 }, true);
const said = ({ troubles, notes }: ReturnType<typeof at8>) =>
  [...troubles.map(({ does }) => does), ...notes.map(({ says }) => says)].join(" ");

test("what is still on after a trouble is on the day, and its hour is not how long every way takes", () => {
  for (const [text, title, start] of [
    ["my car won't start and I have to be at a wedding in an hour", "Wedding", 540],
    ["the bus is not running and I have an exam in 2 hours", "Exam", 600],
    ["traffic is terrible and my interview is in 45 minutes", "Interview", 525],
    ["I missed my train and I have to give a talk at 3", "Give a talk", 900],
  ] as const) {
    const seen = at8(text);
    expect(seen.day.things.map((one) => [one.title, one.start])).toEqual([[title, start]]);
    expect(said(seen), text).not.toMatch(/\d+ minutes/);
  }
  // Nobody knows yet what this does, so it is not told that it does nothing.
  const unsure = at8("dentist at 3, dinner at 7. the boiler exploded and I have to stay until 7");
  expect(said(unsure)).toMatch(/read properly when you build your day/i);
  expect(said(unsure)).not.toMatch(/moves nothing/);
});

test("the preview names nothing as hit that is only hit when a guess of ours is right", () => {
  const DAY = "train at 9, coffee with Sam at 10:30, design review at 12. ";
  for (const [news, hit] of [
    ["My train is cancelled", ["the train"]],
    ["my car won't start", []],
    ["there is a lot of traffic", []],
    ["Sam is sick", ["coffee with Sam"]],
    ["there is a strike and every trip takes an hour", ["the train", "coffee with Sam", "the design review"]],
  ] as const) {
    const { shown, troubles } = at8(DAY + news);
    const broken = new Set(problems(shown).flatMap(({ things }) => things));
    const names = shown.things.filter(({ key }) => broken.has(key)).map(nameThing);
    const tag = troubles.map(({ does }) => does).join(" ");
    expect({ news, names }).toEqual({ news, names: hit });
    for (const name of shown.things.map(nameThing))
      expect(tag.includes(name), `${news}: ${name}`).toBe((hit as readonly string[]).includes(name));
  }
});
