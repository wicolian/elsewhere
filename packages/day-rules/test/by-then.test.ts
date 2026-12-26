import { expect, it } from "vitest";
import { account, applyShock, clock, letters, originOf, plan, read, TEMPERS, toTell } from "../src/index.ts";
import type { Day } from "../src/index.ts";

// "The report by 4" is the latest, and a promise to whoever waits for it. A plan only goes past it when it asks them, and
// then they hear the hour they set. The hour at which you begin is an idea of ours, and nobody hears it as if it was agreed.

const REST = "10 team meeting, lunch with Zora at 1, dinner with Oskar at 8";
/** What they say, the thing it is about, and who can give more time. */
const PROMISES: readonly [text: string, thing: RegExp, to?: string][] = [
  ["my boss Vilma wants the report by 4", /report/i, "Vilma"],
  ["slides for Bruno no later than 4", /slides/i, "Bruno"],
  ["I have until 4 to finish the slides", /slides/i],
  ["the budget has to be finished by 4", /budget/i],
  ["essay due at 4", /essay/i],
  ["send the invoice to Bruno before 4", /invoice/i, "Bruno"],
  ["the post office closes at 4 and I need to send a parcel", /parcel/i],
];
const TROUBLES = ["I am stuck at the garage until 3:45", "I have a fever and can't work until 4"];

/** What a model writes down of the first of them. */
const toldDay = (): Day => {
  const before = read(REST, { minute: 480 }).day,
    text = "my boss Vilma wants the report by 4";
  const { people, things } = account(before, text, {
    people: [{ name: "Vilma", role: "adult", side: "work" }],
    things: [{ key: "report", said: text, title: "Report", place: "work", by: "16:00", with: ["Vilma"] }],
    news: [],
    questions: [],
  });
  return { ...before, people: [...before.people, ...people], things: [...before.things, ...things] };
};

it("nothing goes past the hour they have to be ready by, unless whoever set it is asked, and hears that hour", () => {
  const wrong: string[] = [];
  const days = [
    ...PROMISES.map(([text, ...more]) => [read(`${text}, ${REST}`, { minute: 480 }).day, ...more] as const),
    [toldDay(), /report/i, "Vilma"] as const,
  ];
  for (const [day, title, to] of days) {
    const thing = day.things.find((one) => title.test(one.title));
    if (thing?.end !== 16 * 60) {
      wrong.push(`${title} is not in the day, or not by 4`);
      continue;
    }
    for (const trouble of TROUBLES) {
      const heard = read(trouble, { minute: 480, day }),
        broken = applyShock(heard.day, heard.shock!);
      for (const { key } of TEMPERS) {
        const after = plan(broken, key).day,
          written = letters(broken, after);
        const isPast = after.things.some(
          (one) => originOf(one.key) === thing.key && (one.state !== "on" || one.end > 16 * 60),
        );
        const who = day.people.find(({ name }) => name === to)?.key;
        if (isPast && !written.some((one) => one.to === who && one.asks && one.text.includes("by 4 pm")))
          wrong.push(`${key}: ${thing.title} is late, and nobody is asked`);
        const said = [...written, ...toTell(broken, after)].map((one) =>
          "text" in one ? one.text : one.says,
        );
        const ours = said.find((one) => new RegExp(`(?:from|instead of) ${clock(thing.start)}`).test(one));
        if (ours) wrong.push(`${key}: ${ours}`);
      }
    }
  }
  expect(wrong).toEqual([]);
});
