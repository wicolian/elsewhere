import { originOf } from "./parts.ts";
import { inThing, isAhead } from "./problems.ts";
import { HOME } from "./types.ts";
import type { Day, Thing, Wish } from "./types.ts";

/** Whose it is, whoever does it today. */
export const ownerOf = (thing: Thing): string | null =>
  thing.whose === undefined ? thing.doer : thing.whose;

/** The same thing with somebody else, who may be the one it always belonged to. */
export function handed(thing: Thing, doer: string | null): Thing {
  const { whose: _, ...rest } = thing,
    owner = ownerOf(thing);
  const now = { ...rest, doer, with: thing.with.filter((who) => who !== doer) };
  if (doer !== owner) return { ...now, whose: owner };
  // Whoever gave it away because the car broke down has no car now either.
  const isStranded = thing.doer !== doer && now.ride === "lost" && !now.stuck && !needsNoWay(now);
  return isStranded ? { ...now, stuck: "There is still no way to get there" } : now;
}

/** Nobody travels to it. */
export const needsNoWay = ({ place, where }: Thing) => place === "online" || where === HOME;

/** What this person only does because an earlier plan asked them to. "Leo stays with Jo" is a word about Jo too, so that is none. */
export const favoursOf = (day: Day, who: string, wishes: readonly Wish[] = day.wishes ?? []): Thing[] =>
  day.things.filter(
    (thing) =>
      thing.state === "on" &&
      isAhead(day, thing) &&
      ((thing.doer === who && ownerOf(thing) !== who) || thing.ride === who) &&
      !staysWith(thing, wishes),
  );

/** Still to come, and theirs or with them, and not only because an earlier plan asked them to. */
export const isPartOf = (day: Day, thing: Thing, who: string): boolean =>
  thing.state === "on" &&
  isAhead(day, thing) &&
  inThing(thing, who) &&
  !(thing.doer === who && ownerOf(thing) !== who);

/** They said themselves that whoever does it goes on doing it. */
export const staysWith = (thing: Thing, wishes: readonly Wish[]): boolean =>
  wishes.some(
    (wish) => wish.kind === "keep" && wish.thing === originOf(thing.key) && wish.what.includes("who"),
  );
