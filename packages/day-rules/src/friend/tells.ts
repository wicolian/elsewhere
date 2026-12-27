// What a plan says to the people in it, in the words of whoever thought of the plan.
import type { Letter } from "../letters.ts";
import type { ToTell } from "../to-tell.ts";
import type { Day, Tell, Thing, Way } from "../types.ts";

/** The things of a day that somebody typed, on which a plan has done something and said so itself. */
export const isTold = (day: Day, was: Thing | undefined, now: Thing) =>
  day.friend !== undefined && now.told !== undefined && now.told !== was?.told;

function* freshly(before: Day, after: Day): Generator<{ thing: Thing; tell: Tell }> {
  if (!after.friend) return;
  const old = new Map(before.things.map((one) => [one.key, one]));
  for (const thing of after.things)
    if (thing.tells && JSON.stringify(thing.tells) !== JSON.stringify(old.get(thing.key)?.tells))
      for (const tell of thing.tells) yield { thing, tell };
}

/** Joan is asked once, and drives them three times. */
const withThem = (before: Day, after: Day, who: string): string[] =>
  after.things
    .filter(({ key, doer, ride, state }) => {
      const was = before.things.find((one) => one.key === key);
      return state === "on" && ((ride === who && was?.ride !== who) || (doer === who && was?.doer !== who));
    })
    .map(({ key }) => key);

/** For everybody who is in the day. */
export function lettersSaid(before: Day, after: Day): Letter[] {
  const all = new Map<string, Letter>();
  for (const { thing, tell } of freshly(before, after)) {
    if (tell.to === null || !after.people.some(({ key }) => key === tell.to)) continue;
    const had = all.get(tell.to);
    all.set(tell.to, {
      to: tell.to,
      asks: tell.asks || had?.asks === true,
      about: [...new Set([...(had?.about ?? []), thing.key, ...withThem(before, after, tell.to)])],
      text: had ? `${had.text} ${tell.text}` : tell.text,
    });
  }
  return [...all.values()];
}

/** For whoever no message reaches: they are called. */
export const callsSaid = (before: Day, after: Day): ToTell[] =>
  [...freshly(before, after)].flatMap(({ thing, tell }) =>
    tell.to === null ? [{ who: tell.name, thing: thing.key, says: `Tell ${tell.name}: “${tell.text}”` }] : [],
  );

/** The whole plan in its planner's words, as long as nobody has changed anything about it since. */
export function wayIn(before: Day, after: Day): Way | null {
  if (!after.friend) return null;
  const old = new Map(before.things.map((one) => [one.key, one]));
  const changed = after.things.filter((one) => JSON.stringify(one) !== JSON.stringify(old.get(one.key)));
  if (!changed.every((one) => isTold(after, old.get(one.key), one))) return null;
  return changed.find(({ way }) => way)?.way ?? null;
}
