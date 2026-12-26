import { measure } from "./measure.ts";
import { cameFrom } from "./parts.ts";
import { isAhead, troubles } from "./problems.ts";
import { TEMPERS } from "./tempers.ts";
import type { TemperKey } from "./tempers.ts";
import type { Day, Thing } from "./types.ts";
import { granted } from "./wishes/possible.ts";
import { agree, list, nameThing } from "./words.ts";

/** What these three give up for: when the name comes true, and when it only gets closer. The others only touch what is in the way. */
const WHY: Partial<Record<TemperKey, [whole: string, partly: string]>> = {
  home: ["So that you can stay in", "So that you go out less"],
  room: ["To leave you room to breathe", "To leave you a little more room"],
  evening: ["To free your evening", "To be done earlier tonight"],
};

/**
 * What a plan calls off although nothing was wrong with it, and why: "To free your evening, dinner with Jo waits for another
 * day." It belongs first, before anything else the plan says. Null when all that it gives up had to give way.
 */
export function forItsName(temper: TemperKey, real: Day, made: Day): string | null {
  const [before, after] = granted(real, made) as [Day, Day],
    why = WHY[temper];
  if (!why) return null;
  const isTrue = TEMPERS.find(({ key }) => key === temper)!.keeps(measure(before, after));
  const inTrouble = new Set(troubles(before, before).flatMap(({ things }) => things.map(({ key }) => key)));
  const given = before.things.flatMap((was) => {
    const now = after.things.filter((t) => cameFrom(before, t) === was);
    if (was.state !== "on" || !isAhead(before, was) || inTrouble.has(was.key)) return [];
    return now[0] && now.every((t) => t.state !== "on") && couldStay(before, after, was) ? [now[0]] : [];
  });
  const says = [
    those(given, "later", "waits", "for another day"),
    those(given, "off", "is", "off today"),
  ].filter(Boolean);
  return says.length ? `${why[isTrue ? 0 : 1]}, ${says.join(", and ")}.` : null;
}

/** Nothing else would break with it back on the day. */
const couldStay = (before: Day, after: Day, was: Thing) =>
  !troubles({ ...after, things: after.things.map((t) => (t.key === was.key ? was : t)) }, before).length;

function those(all: Thing[], state: Thing["state"], verb: string, rest: string): string | null {
  const some = all.filter((t) => t.state === state),
    [one] = some;
  if (!one) return null;
  const many: Record<string, string> = { waits: "wait", is: "are" };
  return `${list(some.map(nameThing))} ${some.length > 1 ? many[verb] : agree(one, verb)} ${rest}`;
}
