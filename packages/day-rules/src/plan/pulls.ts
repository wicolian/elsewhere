import { canTake } from "../fixed.ts";
import { canHelp, LeverError, pull } from "../levers.ts";
import type { LeverName } from "../levers.ts";
import { cameFrom, newPartKey } from "../parts.ts";
import { HOME } from "../types.ts";
import type { Day, Thing } from "../types.ts";
import { personOf } from "../words.ts";

export type Pull = { name: LeverName; args: Record<string, string | number> };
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

/** Everything that happens to one thing. */
function change(plan: Plan, before: Day, after: Day, was: Thing): Plan {
  const pulls = [...plan.pulls];
  let day = plan.day;
  const run = (name: LeverName, args: Pull["args"]) => {
    pulls.push({ name, args });
    day = pull(day, name, args).day;
  };

  const now = after.things.find((t) => t.key === was.key)!;
  if (now.state !== was.state) {
    run(now.state === "off" ? "drop" : now.state === "later" ? "later" : "restore", { thing: was.key });
    if (now.state !== "on") return { pulls, day };
  }
  if (now.place !== was.place) run(now.where === HOME ? "atHome" : "goOnline", { thing: was.key });
  if (now.start !== was.start) run("move", { thing: was.key, start: now.start });

  const [first, ...rest] = joined(before, after, was, now);
  const minutes = (rest[rest.length - 1] ?? first!).end - first!.start;
  if (minutes !== was.end - was.start) run("shorten", { thing: was.key, minutes });
  // Who hands a thing on is not in it any more. That is how somebody who only came along stays out of it.
  let holder = was.doer;
  const spare = new Set(was.with.filter((p) => p !== first!.doer && !first!.with.includes(p) && canHelp(personOf(before, p))));
  while (spare.size) {
    // A thing is a job as long as somebody from work has it. So the order matters, and sometimes it goes back in between.
    const thing = day.things.find((t) => t.key === was.key)!;
    const next = [...spare].find((p) => canTake(day, thing, p)) ?? (holder === was.doer || was.doer === null ? [...spare][0]! : was.doer);
    run("hand", { thing: was.key, to: next });
    spare.delete(next);
    holder = next;
  }
  if (first!.doer !== holder) run("hand", { thing: was.key, to: first!.doer! });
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
  const parts = [now, ...after.things.filter((t) => !own.has(t.key) && cameFrom(before, t) === was)].sort((a, b) => a.start - b.start);
  const found: Thing[] = [];
  for (const part of parts) {
    const last = found[found.length - 1];
    if (last && last.doer === part.doer) found[found.length - 1] = { ...last, end: part.end };
    else found.push(part);
  }
  return found;
}
