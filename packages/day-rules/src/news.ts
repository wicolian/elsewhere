import { isWaitingFor, needsMoreTime } from "./due.ts";
import { cameFrom } from "./parts.ts";
import { inThing } from "./problems.ts";
import type { Day, Thing } from "./types.ts";
import { personOf } from "./words.ts";

/** One thing one person has to hear. */
export type News = {
  who: string;
  kind: "take" | "drive" | "move" | "later" | "back" | "off" | "handed" | "released" | "short";
  was: Thing | null;
  now: Thing;
};

/** These need an answer. The others only tell. */
export const ASKS: ReadonlySet<News["kind"]> = new Set(["take", "drive", "move", "later", "back"]);

/** An hour less with somebody who has kept that hour free is a question too. */
export const needsAnswer = ({ kind, was }: News): boolean =>
  ASKS.has(kind) || (kind === "short" && was?.whole === true);

/** Who has to hear what when `before` becomes `after`. You and children never get news. */
export function news(before: Day, after: Day): News[] {
  const found: News[] = [];
  const hears = new Set(
    after.people.filter((p) => p.role === "adult" || p.role === "desk").map((p) => p.key),
  );
  const old = new Map(before.things.map((t) => [t.key, t]));

  for (const now of after.things) {
    const itself = old.get(now.key);
    if (itself === now) continue;
    const was = itself ?? cameFrom(before, now) ?? null;
    const isPart = !itself && was !== null;
    const tell = (who: string | null, kind: News["kind"]) => {
      if (who !== null && hears.has(who)) found.push({ who, kind, was, now });
    };

    if (now.state !== "on") {
      if (was?.state === "on")
        for (const who of [was.doer, ...was.with]) tell(who, now.state === "off" ? "off" : "later");
      continue;
    }
    if (was === null) {
      for (const who of [now.doer, ...now.with]) tell(who, "take");
      continue;
    }
    if (was.state !== "on") {
      for (const who of [now.doer, ...now.with]) tell(who, "back");
      continue;
    }

    const elsewhere = !isPart && (now.start !== was.start || now.where !== was.where);
    const newDoer = now.doer !== was.doer;
    if (now.ride !== undefined && now.ride !== was.ride) tell(now.ride, "drive");
    if (newDoer) tell(now.doer, "take");
    if (newDoer && !inThing(now, was.doer ?? "")) tell(was.doer, "released");
    for (const who of [...(newDoer ? [] : [now.doer]), ...now.with]) {
      // As long as Vilma has the report by four, it is all the same to her when you write it.
      if (isWaitingFor(now, who)) {
        if (needsMoreTime(was, now)) tell(who, "move");
        else if (newDoer) tell(who, "handed");
        continue;
      }
      if (elsewhere) tell(who, "move");
      if (newDoer) tell(who, "handed");
      if (elsewhere || newDoer) continue;
      if (
        now.end < was.end &&
        !after.things.some((t) => t !== now && !old.has(t.key) && cameFrom(before, t) === was)
      )
        tell(who, "short");
    }
    // Whoever is not needed any more hears it. When that is you, whoever does it hears that you are not coming.
    for (const who of was.with) {
      if (inThing(now, who)) continue;
      if (who !== "you") tell(who, personOf(after, who)?.role === "desk" ? "off" : "released");
      else if (!newDoer) tell(now.doer, "off");
    }
  }
  return found;
}
