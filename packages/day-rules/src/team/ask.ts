import { ASKS, news } from "../news.ts";
import type { News } from "../news.ts";
import type { Day, Thing } from "../types.ts";
import { agree, clock, doThing, nameThing, upper, whoIn } from "../words.ts";
import { isAway } from "./load.ts";

/** What one person of a team hears of a change. Without `asks` they only have to know. */
export type TeamAsk = { who: string; asks: boolean; things: string[]; text: string };

/** One short message for everybody a plan touches, and none for whoever is not there. */
export function teamAsks(before: Day, after: Day): TeamAsk[] {
  const byPerson = new Map<string, News[]>();
  for (const item of news(before, after))
    if (!isAway(after, item.who)) byPerson.set(item.who, [...(byPerson.get(item.who) ?? []), item]);
  return [...byPerson].map(([who, items]) => {
    const asks = items.some(({ kind }) => ASKS.has(kind));
    // What they are asked comes first. What they only have to know can wait until they have read it.
    const sorted = [...items].sort((a, b) => Number(ASKS.has(b.kind)) - Number(ASKS.has(a.kind)));
    return {
      who,
      asks,
      things: [...new Set(items.filter(({ kind }) => !asks || ASKS.has(kind)).map(({ now }) => now.key))],
      text: [...new Set(sorted.map((item) => sentence(after, item)))].join(" "),
    };
  });
}

/** Half of a thing needs both of its hours. */
const when = ({ start, end }: Thing, isPart = false) =>
  isPart || end - start >= 90 ? `from ${clock(start)} to ${clock(end)}` : `at ${clock(start)}`;
const doing = (thing: Thing) => doThing(thing) ?? `do ${nameThing(thing)}`;

function sentence(day: Day, { kind, was, now }: News): string {
  const name = nameThing(now),
    isPart = was !== null && was.end - was.start !== now.end - now.start;
  switch (kind) {
    case "take":
    case "drive":
      return `Could you ${doing(now)} ${when(now, isPart)}?`;
    case "move":
      return was && was.start !== now.start
        ? `Can ${name} be ${when(now)} instead of ${clock(was.start)}?`
        : `Can ${name} be somewhere else today?`;
    case "back":
      return `Can ${name} happen after all, ${when(now)}?`;
    case "later":
      return `Can ${name} wait for another day?`;
    case "off":
      return `${upper(name)} ${agree(now, "is")} off today.`;
    case "short":
      return `${upper(name)} ${agree(now, "ends")} at ${clock(now.end)} already.`;
    case "handed":
      return `${upper(whoIn(day, now.doer))} ${doThing(now) ? "comes" : "does it"} instead of ${whoIn(day, was!.doer)}.`;
    case "released":
      return `You don't have to ${doing(now)} ${when(isPart ? now : (was ?? now), isPart)}.`;
  }
}
