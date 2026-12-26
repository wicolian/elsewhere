import { clock, list, nameOf, nameThing, without, type Day, type Thing } from "day-rules";
import type { Letter } from "../../live/types";

/** What a message asks this person for, thing by thing. It cannot go ahead without them, as the server sees it too. */
export const partsOf = (day: Day, { to, about }: Letter): Thing[] =>
  day.things
    .filter(
      ({ key, state, doer, with: others }) =>
        about.includes(key) && state === "on" && (doer === to || others.includes(to)),
    )
    .sort((a, b) => a.start - b.start);

/** Your lunch with Dad is just lunch to Dad. */
export const titleFor = (day: Day, to: string, { title }: Thing) => without(title, nameOf(day, to));

/** What they write back after a yes to one thing and a no to another. */
export function saySome(day: Day, to: string, parts: Thing[], cant: string[]): string {
  const named = parts.map((thing) => {
    const title = titleFor(day, to, thing);
    // One afternoon in two halves is twice the same thing, so then the time says which.
    const isTwice = parts.some((other) => other !== thing && titleFor(day, to, other) === title);
    return {
      isNo: cant.includes(thing.key),
      name: nameThing({ title }) + (isTwice ? ` at ${clock(thing.start)}` : ""),
    };
  });
  const those = (isNo: boolean) => list(named.filter((one) => one.isNo === isNo).map(({ name }) => name));
  return `Yes to ${those(false)}. Sorry, no to ${those(true)}.`;
}
