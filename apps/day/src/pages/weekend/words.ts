// The few words of this page.
import { dayAndHour, hour, onAt, upon } from "./places";
import { dayOf, NAMES } from "../../../convex/weekend/fit";
import type { Seen, Thing } from "./side";

const SAYS: Record<string, string> = { Swim: "the swim", Cake: "the cake" };
/** What Jo brings says so on the board, for as long as it stands there. */
export const nameOf = ({ name, by }: Pick<Thing, "name" | "by">) =>
  by ? `${NAMES[by]}’s ${name.toLowerCase()}` : name;
export const brings = ({ name, by, at }: Thing, me: Seen["me"]) =>
  `${by && NAMES[by]}, ${me === "mia" ? "your" : "Mia’s"} partner, is bringing ${yours(name)} ${upon(at)}.`;
/** "dinner", "the swim": the way it is said in a sentence. */
export const inside = (name: string) => SAYS[name] ?? name.toLowerCase();
/** "a haircut", "choir": something you have. */
export const yours = (name: string) =>
  name === "Haircut" || name === "Cake" ? `a ${name.toLowerCase()}` : inside(name);
export const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1);

/** "What if dinner is Sunday, 7 pm?" */
export function whatIf(moved: Thing[], now: Thing[]): string {
  const [one, ...more] = moved;
  // It has just been lifted, or it is back where it came from.
  if (!one) return "What if?";
  if (more.length) return `What if ${moved.length} things move?`;
  const was = now.find(({ id }) => id === one.id)?.at;
  const isSameDay = was !== undefined && dayOf(was) === dayOf(one.at);
  return `What if ${inside(one.name)} is ${isSameDay ? `at ${hour(one.at)}` : dayAndHour(one.at)}?`;
}

export type Last = NonNullable<Seen["last"]>;
export function settled({ moved, state }: Last): string {
  const [one, ...more] = moved;
  if (!one) return "Nothing has changed.";
  if (more.length) return state === "undone" ? "All as it was." : `${moved.length} things have moved.`;
  return `${upper(inside(one.name))} is ${onAt(state === "undone" ? one.was : one.now)}.`;
}

/** How the last what if ended, for whoever knew of it. */
export function howItEnded(last: Last, me: Seen["me"], them: string): { title: string; under: string } {
  const isByMe = last.endedBy === me;
  switch (last.state) {
    case "real":
      return {
        title: settled(last),
        under: last.skipped.length
          ? `${last.skipped.join(" and ")} goes on without you.`
          : `It is on ${them}’s weekend, too.`,
      };
    case "undone":
      return { title: settled(last), under: `${isByMe ? "You" : them} took it back, for both of you.` };
    case "no":
      return { title: isByMe ? "You said no." : `${them} says no.`, under: "Everything is as it was." };
    case "over":
      return { title: "This what if ran out.", under: "It was open for a day. Nothing has changed." };
    case "same":
      return { title: "It is so already.", under: "Somebody made the same thing real." };
    default:
      return isByMe
        ? { title: "This weekend", under: `Drag something, and show it to ${them}.` }
        : { title: `${them} took it back.`, under: "Everything is as it was." };
  }
}
