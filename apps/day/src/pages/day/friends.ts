import {
  agree,
  clock,
  doesThing,
  doThing,
  list,
  nameThing,
  SAMPLES,
  upper,
  type Day,
  type Person,
  type Thing,
} from "day-rules";
import type { Letter } from "../../live/types";
import { inShort } from "./TheirDay";
import { lineOf, type Line } from "./Talk";
import { careOf } from "./trade";

/** Somebody who said yes. `said`: their own words. `film`: them saying it. */
export type Friend = {
  person: Person;
  said: string | null;
  film: Line | null;
  /** what they do for you, or what they agreed to */ does: string;
  helps: boolean;
};

/** Whoever said yes. First the one who helps and said so in words, and then whoever does most. A business has no face. */
export function friendsIn(day: Day, letters: readonly Letter[], sample: string): Friend[] {
  return (
    day.people
      .filter(({ role }) => role === "adult")
      .flatMap((person) => {
        // Somebody who said no to one plan may have said yes to the next.
        const letter = letters.findLast(({ to, asks }) => asks && to === person.key);
        if (!letter || !(letter.state === "yes" || letter.partly)) return [];
        const care = careOf(day).get(person.key);
        const things = day.things.filter((t) => t.state === "on" && !t.light && t.doer === person.key);
        const does = [
          ...(care ? [care.says] : []),
          ...things.map((t) => upper(doesThing(day, t))),
          ...(care || things.length || !letter.shows.length ? [] : [inShort(letter.shows)]),
        ];
        return [
          {
            ...{ person, said: letter.note, helps: !!care || things.length > 0 },
            // A yes to a part of it is in no film.
            film: letter.state === "yes" ? lineOf(sample, person.key, true, true) : null,
            does: `${list(does.map((one, i) => (i ? one.replace(`${person.name} `, "") : one)))}.`,
            minutes: things.reduce((sum, t) => sum + t.end - t.start, care?.minutes ?? 0),
          },
        ];
      })
      // Their own words are worth more here than another hour.
      .sort((a, b) => +(b.helps && !!b.said) - +(a.helps && !!a.said) || b.minutes - a.minutes)
  );
}

/** "Your big pitch stays at 11:30 am, online": what they do themselves, thanks to that. */
export function saved(day: Day, sample: string): string | null {
  const real = SAMPLES.find(({ key }) => key === sample)?.day;
  const [first] = (real?.things ?? [])
    .flatMap((was) => {
      const now = day.things.find(({ key }) => key === was.key);
      return now?.state === "on" && now.doer === "you" && !now.light && !doThing(now) ? [{ was, now }] : [];
    })
    .sort((a, b) => b.was.weight - a.was.weight);
  if (!first) return null;
  const { was, now } = first;
  const at = now.start === was.start ? agree(now, "stays") : agree(now, "moves");
  const where = now.place === was.place ? "" : now.place === "online" ? ", online" : ", at home";
  return `Your ${nameThing(now).replace(/^(?:the|your|an?) /, "")} ${at} ${now.start === was.start ? "at" : "to"} ${clock(now.start)}${where}.`;
}

/** What it cost, all of it, also what an earlier plan gave up. */
export function lossesOf({ things }: Day): string {
  const those = (state: Thing["state"]) =>
    things.filter((t) => !t.light && t.state === state).sort((a, b) => a.start - b.start);
  const says = (gone: Thing[], one: string, more: string, rest: string) =>
    gone.length
      ? [`${upper(list(gone.map(nameThing)))} ${gone.length > 1 ? more : agree(gone[0]!, one)} ${rest}.`]
      : [];
  return (
    [
      ...says(those("off"), "is", "are", "off today"),
      ...says(those("later"), "waits", "wait", "for another day"),
    ].join(" ") || "Everything still happens."
  );
}

/** The day Leo came home with a fever, and nobody else's. */
export const isFever = ({ blocks }: Day, sample: string) =>
  sample === "parent" && blocks.some(({ who, why }) => who === "leo" && why.includes("fever"));
