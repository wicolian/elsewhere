// What a model gets to read about a day: names and things, never a phone number, an address or a token.
import { clock, problems } from "day-rules";
import type { Day } from "day-rules";

const FIRM = {
  time: "the time is fixed",
  who: "nobody else can go",
  place: "the place is fixed",
  today: "it has to happen today",
};

export function tellDay(day: Day): string {
  const name = new Map(day.people.map((person) => [person.key, person.name]));
  const who = (key: string | null) => (key === null ? "nobody yet" : `${name.get(key) ?? key} (${key})`);
  const when = (from: number, until: number) => `${clock(from)} to ${clock(until)} (${from} to ${until})`;
  return [
    `It is ${clock(day.minute)}, minute ${day.minute}. Getting from one place to another takes ${day.travel} minutes.`,
    day.wrong ? `What happened: ${quote(day.wrong)}` : "",
    "",
    "People:",
    ...day.people.map(
      ({ key, name, role, side }) =>
        `- ${key}: ${quote(name)}, ${{ you: "whose day this is", adult: "an adult", child: "a child", desk: "a business" }[role]}, from ${side}`,
    ),
    "",
    "Things:",
    ...day.things.map(
      (thing) =>
        `- ${thing.key}: ${quote(thing.title)}, ${when(thing.start, thing.end)}, at ${quote(thing.where)} (${thing.place}), done by ${who(thing.doer)}` +
        (thing.with.length ? `, with ${thing.with.map(who).join(", ")}` : "") +
        `, importance ${thing.weight} of 3` +
        thing.firm.map((what) => `, ${FIRM[what]}`).join("") +
        (thing.light ? ", somebody only has to be there" : "") +
        (thing.state === "off" ? ", DROPPED" : thing.state === "later" ? ", LEFT FOR ANOTHER DAY" : "") +
        (thing.stuck ? `, cannot happen like this: ${quote(thing.stuck)}` : ""),
    ),
    "",
    "Who cannot do what:",
    ...(day.blocks.length
      ? day.blocks.map(
          (block) =>
            `- ${who(block.who)}, ${when(block.from, block.until)}: ${block.where ? `has to be at ${quote(block.where)}` : "can do nothing"}. ${quote(block.why)}`,
        )
      : ["- nothing"]),
    "",
    tellProblems(day),
  ].join("\n");
}

export function tellProblems(day: Day, before?: Day): string {
  const left = problems(day, before);
  return left.length
    ? `Problems left:\n${left.map(({ says }) => `- ${says}`).join("\n")}`
    : "No problems left. The day works.";
}

/** For an agent whose plan came out the same as somebody else's. */
export const tellOthers = (plans: string[][]) =>
  `Other plans for this day exist already. Make one that is clearly different from all of them:\n${plans.map((says) => `- ${says.map(quote).join(" ")}`).join("\n")}`;

/** People wrote these words. In quotes and on one line, so they cannot look like part of the instructions. */
const quote = (text: string) => JSON.stringify(text.replace(/\s+/g, " "));
