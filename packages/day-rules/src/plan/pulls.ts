import { isBorrowed } from "../gear.ts";
import { canHelp, LeverError, pull } from "../levers.ts";
import type { LeverName } from "../levers.ts";
import { cameFrom, newPartKey } from "../parts.ts";
import { HOME } from "../types.ts";
import type { Day, Thing } from "../types.ts";
import { personOf } from "../words.ts";

/** What a plan may do: what a planner may, and borrowing what broke. */
export type Pull = { name: LeverName | "borrow" | "change"; args: Record<string, unknown> };
export type Plan = { pulls: Pull[]; day: Day };

/**
 * The shortest list of levers that turns one day into the other, and the day they really make.
 * A lever may only work after another one (dinner can be at home once somebody else takes your flight),
 * so a thing that can't change yet waits for the rest. Null when the levers can't get there.
 */
export function replay(before: Day, after: Day): Plan | null {
  let plan: Plan = { pulls: [], day: before };
  let waiting = before.things.filter((was) => after.things.find((t) => t.key === was.key) !== was);
  while (waiting.length) {
    const stuck: Thing[] = [];
    for (const was of waiting) {
      try {
        plan = change(plan, before, after, was);
      } catch (e) {
        if (!(e instanceof LeverError)) throw e;
        stuck.push(was);
      }
    }
    if (stuck.length === waiting.length) return null;
    waiting = stuck;
  }
  return plan;
}

/** The day after these levers. Null when one of them does not work on it. */
export function follow(day: Day, pulls: Pull[]): Plan | null {
  try {
    return { pulls, day: pulls.reduce((now, { name, args }) => pull(now, name, args).day, day) };
  } catch (e) {
    if (e instanceof LeverError) return null;
    throw e;
  }
}

/**
 * Levers for a day on which a favour is with whoever it belongs to again, as levers for the day as it is, where it is not.
 * What goes on to somebody else, or does not happen, needs no way back.
 */
export function withReturns(day: Day, asked: Day, pulls: Pull[], about = asked.things): Pull[] {
  const returns = about.flatMap(({ key, doer }): Pull[] => {
    const now = day.things.find((one) => one.key === key);
    if (!now || doer === null || now.doer === doer) return [];
    const next = pulls.find(({ name, args }) => args.thing === key && GOES_ON.has(name));
    return next && next.name !== "split" ? [] : [{ name: "hand", args: { thing: key, to: doer } }];
  });
  return returns.length ? [...returns, ...pulls] : pulls;
}
const GOES_ON: ReadonlySet<Pull["name"]> = new Set(["hand", "split", "drop", "later"]);

/** Everything that happens to one thing. */
function change(plan: Plan, before: Day, after: Day, was: Thing): Plan {
  const pulls = [...plan.pulls];
  let day = plan.day;
  const run = (name: Pull["name"], args: Pull["args"]) => {
    pulls.push({ name, args });
    day = pull(day, name, args).day;
  };

  const now = after.things.find((t) => t.key === was.key)!;
  if (now.state !== was.state) {
    run(now.state === "off" ? "drop" : now.state === "later" ? "later" : "restore", { thing: was.key });
    if (now.state !== "on") return { pulls, day };
  }
  if (now.place !== was.place) run(now.where === HOME ? "atHome" : "goOnline", { thing: was.key });
  if (now.ride !== undefined && now.ride !== was.ride && now.ride !== "lost")
    run("ride", { thing: was.key, to: now.ride });
  // Whoever has the laptop for one thing has it for the next one too.
  if (isBorrowed(was, now) && day.things.find((t) => t.key === was.key)!.stuck !== null)
    run("borrow", { thing: was.key });
  if (now.start !== was.start) run("move", { thing: was.key, start: now.start });

  const [first, ...rest] = joined(before, after, was, now);
  const minutes = (rest[rest.length - 1] ?? first!).end - first!.start;
  if (minutes !== was.end - was.start) run("shorten", { thing: was.key, minutes });
  // Who hands a thing on is not in it any more. That is how somebody who only came along stays out of it.
  const spare = was.with.filter(
    (p) => p !== first!.doer && !first!.with.includes(p) && canHelp(personOf(before, p)),
  );
  for (const p of spare) run("hand", { thing: was.key, to: p });
  if (first!.doer !== (spare.at(-1) ?? was.doer)) run("hand", { thing: was.key, to: first!.doer! });
  let last = was.key;
  for (const part of rest) {
    const key = newPartKey(day, was.key);
    run("split", { thing: last, at: part.start, to: part.doer! });
    last = key;
  }
  return { pulls, day };
}

/** The parts of one thing in order. Two neighbours with the same doer are one part. */
function joined(before: Day, after: Day, was: Thing, now: Thing): Thing[] {
  const own = new Set(before.things.map((t) => t.key));
  const parts = [now, ...after.things.filter((t) => !own.has(t.key) && cameFrom(before, t) === was)].sort(
    (a, b) => a.start - b.start,
  );
  const found: Thing[] = [];
  for (const part of parts) {
    const last = found[found.length - 1];
    if (last && last.doer === part.doer) found[found.length - 1] = { ...last, end: part.end };
    else found.push(part);
  }
  return found;
}
