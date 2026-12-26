// More than one thing went wrong, and each of them broke something else. Whoever hears from you hears what broke their part.
import { troubles } from "./problems.ts";
import { isHere } from "./here.ts";
import { RIDE } from "./read/sounds.ts";
import type { Day, Thing } from "./types.ts";
import { personOf } from "./words.ts";

/** True of every day, for when nobody can tell which trouble it was. */
export const FELL_APART = "My day fell apart.";
const MOST = 2;

type Broken = { thing: Thing; others: Thing[]; why: string | null; isTravel: boolean };
/** The planner writes the letters of thousands of plans for one and the same day. */
const known = new WeakMap<Day, Broken[]>();
function brokenIn(day: Day): Broken[] {
  let all = known.get(day);
  if (!all) {
    all = troubles(day, day).flatMap(({ kind, things, block }) =>
      things.map((thing) => ({
        thing,
        others: things.filter((one) => one !== thing),
        why: (kind === "stuck" ? thing.stuck : block && !isHere(day, block) ? block.why : null) ?? null,
        isTravel: kind === "travel",
      })),
    );
    known.set(day, all);
  }
  return all;
}

const sentencesOf = (said: string) =>
  said.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*/g)?.map((one) => one.trim()) ?? [];

/**
 * What to tell somebody about `things`, which are different now. `wrong` is the last that went wrong, and all of it when only
 * one thing did. Null: more than one did, and nothing says which of them this comes from.
 */
export function causeOf(day: Day, wrong: string, things: readonly Thing[]): string[] | null {
  const acting = day.troubles?.filter(({ acts }) => acts).length ?? 0;
  if (!day.several && acting < 2) return [wrong];

  const broken = brokenIn(day),
    told = [...new Set([...broken.flatMap(({ why }) => why ?? []), ...sentencesOf(wrong)])];
  const causes = things.flatMap((thing) => {
    const own = broken.filter((one) => one.thing.key === thing.key);
    const known = own.flatMap(({ why }) => why ?? []);
    if (known.length) return known;
    // Nobody wrote down why it moved, or what it is in the way of. Their sentence about it says so.
    const about = [thing, ...own.flatMap(({ others }) => others)];
    const named = about.flatMap((one) => told.find((says) => names(day, one, says)) ?? []);
    if (named.length) return [named[0]!];
    const ride = own.some(({ isTravel }) => isTravel) && told.find((says) => RIDE.test(says.toLowerCase()));
    return ride ? [ride] : [];
  });
  const found = [...new Set(causes)];
  return found.length && found.length <= MOST ? found : null;
}

const SMALL = /^(?:the|and|for|with|from|your|you|our|pick|take|drop|get|off|out|back|home|new|day)$/;
/** Whether a sentence names a thing, or somebody in it. */
function names(day: Day, { title, with: others }: Thing, says: string): boolean {
  const heard = new Set(says.toLowerCase().match(/\p{L}{3,}/gu) ?? []);
  const people = others.map((key) => personOf(day, key)?.name ?? "");
  return (
    [title, ...people]
      .join(" ")
      .toLowerCase()
      .match(/\p{L}{3,}/gu) ?? []
  ).some((word) => !SMALL.test(word) && heard.has(word));
}
