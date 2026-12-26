import { changes } from "./changes.ts";
import { isDoneBy } from "./due.ts";
import { originOf } from "./parts.ts";
import { problems } from "./problems.ts";
import { HOME } from "./types.ts";
import type { Day } from "./types.ts";
import { clock, doThing, nameThing, noStop, upper } from "./words.ts";

/**
 * What to do, in the few words you would say to a friend: "Take a taxi to Nora", "Move the dentist to 9:15 am", "Dad picks up
 * Leo". It is for a plan that everybody came to, where the name of one planner says nothing. What mends the trouble comes
 * first, then what matters most. Null when nothing changes.
 */
export function doThis(before: Day, after: Day): string | null {
  const wrong = new Set(problems(before).flatMap(({ things }) => things.map(originOf)));
  const [first] = changes(before, after)
    .filter(({ kind }) => kind !== "changed")
    .map((change, i) => {
      const now = after.things.find(({ key }) => key === change.thing)!;
      return { change, now, isWrong: wrong.has(originOf(now.key)), i };
    })
    .sort((a, b) => +b.isWrong - +a.isWrong || b.now.weight - a.now.weight || a.i - b.i);
  if (!first) return null;
  const { change, now } = first,
    it = nameThing(now),
    says = noStop(change.says);
  switch (change.kind) {
    case "moved":
      return isDoneBy(now)
        ? `Finish ${it} by ${clock(now.end)}`
        : `${doThing(now) ? upper(doThing(now)!) : `Move ${it}`} ${doThing(now) ? "at" : "to"} ${clock(now.start)}`;
    case "later":
      return doThing(now) ? `${upper(doThing(now)!)} another day` : `Leave ${it} for another day`;
    case "dropped":
      return / misse?s? /.test(says) ? says.replace(/^You miss /, "Skip ") : `Call off ${it}`;
    case "online":
      return `Do ${it} online`;
    case "home":
      return now.where === HOME && now.place === "home" ? `Have ${it} at home` : says;
    case "shortened": {
      const was = before.things.find(({ key }) => key === now.key);
      const isLess = was && now.end - now.start < was.end - was.start;
      return isLess && !doThing(now) ? `Leave ${it} at ${clock(now.end)}` : says;
    }
    default:
      return upper(says.replace(/ instead of .+$/, "").replace(/^You (?!are\b|have to\b)/, ""));
  }
}
