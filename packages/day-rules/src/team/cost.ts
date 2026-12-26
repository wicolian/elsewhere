// What a plan costs a team, in one line that can be read from across a room, and the name it may go by.
import { cameFrom } from "../parts.ts";
import { isAhead } from "../problems.ts";
import type { Day } from "../types.ts";
import { agree, doesThing, list, nameOf, nameThing, upper } from "../words.ts";
import { changes } from "../changes.ts";
import { mates, takenOver } from "./load.ts";
import type { TeamMeasure } from "./load.ts";
import { teamTemper } from "./ways.ts";
import type { TeamWay } from "./ways.ts";

export type TeamCost = {
  /** "Gia and Dev step in", "The call with the supplier is off today". */
  says: string;
  /** What the plan is called: what it is after, or what it came to when that could not be had. */
  name: string;
  /** Things that don't happen today, and things at another hour. */
  gone: number;
  moved: number;
  /** Whoever is in charge of something they were not in charge of before. */
  takers: string[];
};

const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
const number = (n: number) => NUMBERS[n] ?? String(n);
const things = (n: number) => `${number(n)} ${n === 1 ? "thing" : "things"}`;
/** More names than this are a crowd, and get counted. */
const NAMES = 3;

export function teamCost(before: Day, after: Day, way: TeamWay, measure: TeamMeasure): TeamCost {
  const temper = teamTemper(way);
  const takers = mates(after)
    .map(({ key }) => key)
    .filter((who) => takenOver(before, after, who).length);
  const planned = before.things
    .filter((one) => one.state === "on" && isAhead(before, one))
    .map((was) => ({
      was,
      on: after.things.filter((one) => one.state === "on" && cameFrom(before, one) === was),
    }));
  const gone = planned.filter(({ on }) => !on.length).map(({ was }) => was),
    moved = planned
      .filter(({ was, on }) => on.length && on.every(({ start }) => start !== was.start))
      .map(({ was }) => was);

  const says = () => {
    if (gone.length && moved.length)
      return `${things(gone.length)} ${gone.length === 1 ? "is" : "are"} off, ${number(moved.length).toLowerCase()} ${moved.length === 1 ? "moves" : "move"}`;
    if (gone.length === 1) return `${upper(nameThing(gone[0]!))} ${agree(gone[0]!, "is")} off today`;
    if (gone.length) return `${things(gone.length)} are off today`;
    if (moved.length === 1) return `${upper(nameThing(moved[0]!))} ${agree(moved[0]!, "moves")}`;
    if (moved.length) return `${things(moved.length)} move`;
    if (takers.length > NAMES) return `${number(takers.length)} people step in`;
    if (takers.length > 1) return `${list(takers.map((who) => nameOf(after, who)))} step in`;
    if (takers.length) {
      const who = takers[0]!,
        jobs = takenOver(before, after, who);
      return jobs.length === 1
        ? upper(doesThing(after, jobs[0]!))
        : `${nameOf(after, who)} covers ${number(jobs.length).toLowerCase()} jobs`;
    }
    return changes(before, after)[0]?.says.replace(/\.$/, "") ?? "Nothing changes";
  };
  return {
    says: says(),
    name: temper.keeps(measure) ? temper.name : temper.instead(measure),
    ...{ gone: gone.length, moved: moved.length, takers },
  };
}
