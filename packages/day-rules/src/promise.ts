import { cameFrom } from "./parts.ts";
import { canTake } from "./fixed.ts";
import { measure } from "./measure.ts";
import { plan } from "./plan/plan.ts";
import { bigOnes, everything, keeping, withYourPeople } from "./plan/keeping.ts";
import { NOTHING } from "./plan/lost.ts";
import { FEW_STEPS, rescue } from "./plan/rescue.ts";
import { fitTogether, inThing, isAhead, room, troubles, wayBetween } from "./problems.ts";
import { EVENING_STARTS, ROOM, TEMPERS } from "./tempers.ts";
import type { TemperKey } from "./tempers.ts";
import { HOME } from "./types.ts";
import type { Day, Firm, Thing } from "./types.ts";
import { granted } from "./wishes/possible.ts";
import { agree, clock, list, nameThing, upper, whoIn } from "./words.ts";

/**
 * A plan has the name of its temper on it. This is what stands between the two, in one sentence, or null when the plan does what its name says.
 * `real` has to be the same object every time you ask about one day: the planner makes its eight plans once for it.
 */
export function promise(temper: TemperKey, real: Day, made: Day): string | null {
  // What they asked for themselves is no broken promise: a plan that keeps to it may do less of what its name says.
  const [before, after] = granted(real, made) as [Day, Day];
  const m = measure(before, after);
  if (!m.changed) return null;
  if (temper === "quiet") return tellsMore(before, after);
  if (temper === "big" && !m.keptBig && !m.gaveUpBig) return movedForNothing(before, after);
  if (TEMPERS.find((t) => t.key === temper)!.keeps(m)) return null;
  switch (temper) {
    case "ask":
      return yours(before).some((t) =>
        before.people.some((p) => p.key !== t.doer && !p.saidNo && canTake(before, t, p.key)),
      )
        ? "Nobody takes anything over from you here."
        : "There is nothing in your day that somebody else could take over.";
    case "big":
      return bigOne(before, after);
    case "keep":
      return bigOne(before, after) ?? givenUp(before, after, everything(before));
    case "people":
      return givenUp(before, after, withYourPeople(before));
    case "home":
      return `You still go out for ${list(
        yours(after)
          .filter((t) => t.place !== "online" && t.where !== HOME)
          .map(nameThing),
      )}.`;
    case "evening":
      return stillTonight(after);
    case "room":
      return tightest(after);
  }
}

const rowsOf = (before: Day, after: Day, was: Thing) =>
  after.things.filter((t) => cameFrom(before, t) === was);
const yours = (day: Day) =>
  day.things
    .filter((t) => t.state === "on" && isAhead(day, t) && inThing(t, "you"))
    .sort((a, b) => a.start - b.start);

/** What does not happen today, and whether that had to be. `promised` is what the name of the plan is about. */
function givenUp(before: Day, after: Day, promised: Thing[]): string | null {
  const gone = promised.filter((t) => rowsOf(before, after, t).every((row) => row.state !== "on"));
  if (!gone.length) return null;
  const names = list(gone.map(nameThing));
  if (gone.every((t) => cannotStay(before, [t], ["today"])))
    return upper(`${names} can't happen today, whatever you do.`);
  return cannotStay(before, promised, ["today"])
    ? `Not everything fits today, whatever you do, so this plan gives up ${names}.`
    : `This plan gives up ${names}.`;
}

/** What today is about happens without you, or in part, or not at all. */
function bigOne(before: Day, after: Day): string | null {
  const gone = givenUp(before, after, bigOnes(before));
  if (gone) return gone;
  for (const was of bigOnes(before)) {
    const other = rowsOf(before, after, was).find((t) => t.state === "on" && t.doer !== was.doer);
    if (!other) continue;
    const name = nameThing(was),
      needed = cannotStay(before, [was], ["today", "who"]);
    return needed
      ? upper(`${name} can't stay with ${whoIn(before, was.doer)} today, whatever you do.`)
      : `This plan hands ${name} to ${whoIn(after, other.doer)}.`;
  }
  return null;
}

/** It still is today and still yours, but at another time or place. That is fine when there was no other way. */
function movedForNothing(before: Day, after: Day): string | null {
  const big = bigOnes(before),
    moved = big.filter((t) => rowsOf(before, after, t).some((row) => row !== t));
  const better = moved.length && keeping(before, big, ["today", "who", "time", "place"]);
  return better && measure(before, better).keptBig
    ? `This plan changes ${list(moved.map(nameThing))}, and that is not needed.`
    : null;
}

function cannotStay(before: Day, things: Thing[], firm: Firm[]): boolean {
  let answers = asked.get(before);
  if (!answers) asked.set(before, (answers = new Map()));
  const what = JSON.stringify([things.map(({ key }) => key), firm]);
  let answer = answers.get(what);
  if (answer === undefined)
    answers.set(
      what,
      (answer = keeping(before, things, firm) === null && Boolean(rescue(before, NOTHING, FEW_STEPS))),
    );
  return answer;
}
/** Every plan for one day asks the same, and it takes a long look to find out. */
const asked = new WeakMap<Day, Map<string, boolean>>();

function tellsMore(before: Day, after: Day): string | null {
  const people = (day: Day) => {
    const m = measure(before, day);
    return m.asks.length + m.tells.length + m.outside;
  };
  const works = TEMPERS.map((t) => plan(before, t.key).day).filter((day) => !troubles(day, before).length);
  return works.some((day) => people(day) < people(after))
    ? "Another plan gets by with fewer messages."
    : null;
}

function stillTonight(after: Day): string | null {
  const late = yours(after).filter((t) => t.end > EVENING_STARTS);
  return late.length
    ? upper(`${list(late.map(nameThing))} ${late.length > 1 ? "are" : agree(late[0]!, "is")} still tonight.`)
    : null;
}

function tightest(after: Day): string | null {
  const all = yours(after);
  for (const [i, a] of all.entries())
    for (const b of all.slice(i + 1)) {
      const spare = room(a, b) - wayBetween(after, a, b);
      if (b.start < a.end || spare >= ROOM || fitTogether(a, b)) continue;
      return upper(
        spare
          ? `there are only ${spare} minutes to spare between ${nameThing(a)} and ${nameThing(b)}, at ${clock(b.start)}.`
          : `${nameThing(a)} and ${nameThing(b)} sit back to back, at ${clock(b.start)}.`,
      );
    }
  return null;
}
