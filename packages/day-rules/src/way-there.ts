// How somebody gets to a thing when their own car is gone. A plan that keeps the interview says how you get to the interview.
import { needsNoWay } from "./favours.ts";
import { takesTheBus } from "./levers.ts";
import { driverOf } from "./problems.ts";
import type { Day, Thing } from "./types.ts";
import { whoIn } from "./words.ts";

/** "by taxi", "by bus", "with a lift from Dad". Null when they go as they always do, and when there is nowhere to go. */
export function wayThere(day: Day, thing: Thing): string | null {
  if (thing.state !== "on" || needsNoWay(thing)) return null;
  if (thing.ride === "taxi") return "by taxi";
  if (thing.ride === "bus") return takesTheBus(thing) ? "by bus" : null;
  const driver = driverOf(day, thing);
  return driver ? `with a lift from ${whoIn(day, driver.key)}` : null;
}

/** Every thing they take the bus to, in the order of the day. */
export const byBus = (day: Day): Thing[] =>
  day.things
    .filter((one) => one.state === "on" && one.end > day.minute && takesTheBus(one))
    .toSorted((a, b) => a.start - b.start);
