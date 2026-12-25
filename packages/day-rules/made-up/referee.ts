import { clock } from "../src/index.ts";
import type { Day, Thing } from "../src/index.ts";
import { slowProblems } from "../test/slow.ts";
import type { MadeUp } from "./day.ts";

const HOME = "Home", ONLINE = "Online";
const SEVEN = 7 * 60, TEN_PM = 22 * 60;
const length = (t: Thing) => t.end - t.start;

/**
 * Everything wrong with a plan, whoever made it. Empty: the plan works.
 * It shares no code with the planner, its levers or its checker, and it knows what they are not told: when a shop is open, and what nobody can do for you.
 */
export function referee({ day, truth }: MadeUp, after: Day): string[] {
  const wrong = [...slowProblems(after)];
  const people = new Map(day.people.map((p) => [p.key, p]));
  const starts = day.things.map((t) => t.start);
  for (const was of day.things) {
    const parts = after.things.filter((t) => t.key.split("~")[0] === was.key).sort((a, b) => a.start - b.start);
    const on = parts.filter((t) => t.state === "on"), say = (what: string) => wrong.push(`${was.title}: ${what}`);
    if (!parts.length) say("is missing");
    if (was.end <= day.minute) {
      if (JSON.stringify(parts) !== JSON.stringify([was])) say("is over, and changed all the same");
      continue;
    }
    const [first, last] = [on[0], on[on.length - 1]];
    if (!first || !last || was.state !== "on") continue;

    // A cancelled flight can be swapped for a later one. Nothing else with a fixed time moves.
    const isSwap = was.stuck !== null && (was.place === "airport" || was.place === "station") && first.start > was.start && length(first) === length(was);
    const isMoved = first.start !== was.start || last.end !== was.end;
    if (isMoved && was.firm.includes("time") && !isSwap) say(`has a fixed time, and is now from ${clock(first.start)} to ${clock(last.end)}`);
    if (first.start !== was.start && first.start < day.minute) say("moved into the past");
    if (isMoved && (first.start < Math.min(SEVEN, ...starts) || first.start > Math.max(TEN_PM, ...starts))) say(`is in the night now, at ${clock(first.start)}`);
    for (const [i, part] of on.entries()) if (i && part.start !== on[i - 1]!.end) say("has a gap between its parts");

    // Trouble has no truth of its own: what came with it is as firm as it says.
    const real = truth.get(was.key) ?? { own: was.firm.includes("who"), online: was.place === "work", home: was.place === "home", open: [0, 36 * 60], least: length(was), by: was.place === "work" ? "work" as const : "home" as const };
    if (last.end - first.start < Math.min(real.least, length(was))) say(`is only ${last.end - first.start} minutes long`);
    for (const part of on) {
      const isAway = part.where === was.where && part.place === was.place;
      if (!isAway && was.firm.includes("place")) say(`can't be somewhere else, and is now at ${part.where}`);
      else if (!isAway && !(part.where === ONLINE && real.online) && !(part.where === HOME && real.home)) say(`makes no sense at ${part.where}`);
      if (isMoved && isAway && (part.start < Math.min(real.open[0], was.start) || part.end > Math.max(real.open[1], was.end))) say(`is closed from ${clock(part.start)} to ${clock(part.end)}`);

      const doer = people.get(part.doer ?? "");
      if (part.doer === was.doer || !doer || doer.key === "you") continue;
      if (real.own || was.firm.includes("who")) say(`can't be done by ${doer.name}`);
      else if (doer.role === "desk") say(`is not what ${doer.name} is for`);
      else if (real.by !== "anybody" && real.by !== doer.side) say(real.by === "work" ? `is a job, and ${doer.name} is not a colleague` : `is not what ${doer.name} from work does for you`);
      else if (new RegExp(`\\b${doer.name}\\b`).test(was.title.replace(/ with .*/, ""))) say(`is about ${doer.name}`);
    }
  }
  return wrong;
}
