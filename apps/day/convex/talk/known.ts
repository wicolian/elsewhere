// What a planner can do about a wish without a model: one thing at one hour, one thing for somebody else, and whom it asks.
import { afresh, changes, list, measure, nameThing, nearby, withWishes } from "day-rules";
import type { Day } from "day-rules";
import type { Pull } from "../crew";
import { cantAloud, doneAloud } from "./aloud";
import { mayIn, nothing, SO } from "./job";
import type { Did, Job } from "./job";
import type { Wish } from "./plain";
import {
  after,
  asksTrust,
  followsFrom,
  isSo as isLikeThat,
  missing,
  offersAbout,
  offersFor,
  pullsOf,
  whyNot,
  worst,
} from "./rules";
import type { Offer } from "./rules";
import { asked, asksOnly, leftOut, noSuchDay, notDone, tooMany, whoIsAsked } from "./whom";
import type { Whom } from "./whom";

/** "Can Jo pick up Leo?" Done, or not and why. null: something else has to change with it, and that takes a model. */
export function byHand(job: Job, { thing, who }: { thing: Day["things"][number]; who: string }): Did | null {
  if (thing.state === "on" && thing.doer === who) return { ...nothing(job), says: SO };
  const pulls: Pull[] = [{ name: "hand", args: { thing: thing.key, to: who } }];
  const day = mayIn(job).can(pulls[0]!) ? after(job.now, pulls) : null;
  const trust = typeof day === "string" && asksTrust(job, thing.key, who);
  if (trust) return { ...nothing(job), ...trust };
  if (typeof day === "string")
    return { ...nothing(job), says: cantAloud(day), offers: offersAbout(job, [thing.key], mayIn(job)) };
  if (!day || missing(job, day).length) return null;
  return { ...nothing(job), day, pulls, says: doneAloud(changes(job.now, day)), changed: true };
}

/** One thing at one hour. The rules do it as it was said or not at all, and then they know what does work. */
export function byRules(job: Job, wish: Wish): Did {
  if (isLikeThat(wish)) return { ...nothing(job), says: SO };
  const pulls = pullsOf(job, wish) as Pull[] | null;
  const day = pulls ? after(job.now, pulls) : `No ${wish.how} hour works for ${nameThing(wish.thing)}.`;
  const wrong = typeof day === "string" ? undefined : worst(missing(job, day), [wish.thing.key]);
  if (typeof day !== "string" && !wrong)
    return { ...nothing(job), day, pulls: pulls!, says: doneAloud(changes(job.now, day)), changed: true };
  return {
    ...nothing(job),
    says: cantAloud(typeof day === "string" ? day : whyNot(day, wrong!)),
    offers: offersFor(job, wish, mayIn(job)),
  };
}

/** How many people it asks that they want left out of it. */
export const extra = ({ real, now, whom }: Job, day: Day) => (whom ? tooMany(real, now, whom, day) : 0);
/** Whoever spoke about whom it asks wants to know about all of them, and not only about what is new. */
export const follows = (job: Job, day: Day) => (job.whom ? whoIsAsked(job.real, day) : followsFrom(job, day));

/** What one person too many costs, next to what a plan is worth. */
const TOO_MANY = 100,
  /** They like this plan, so the less of it changes the better. */
  CHANGED = 1.5,
  NEW_PLAN = 4;
const LEVERS_PER_OFFER = 6;
/**
 * "Ask only Dad." The rules look for such a day near this plan first, so that what they changed before stays, and then from the
 * start. `from` is what a model has done of it already.
 */
export function byWhom(
  job: Job,
  whom: Whom,
  from: Pick<Did, "day" | "pulls" | "isAfresh"> = nothing(job),
): Did {
  const { real, now, text } = job,
    { temper, can } = mayIn(job);
  const rowOf = ({ state, start, doer, where }: Day["things"][number]) => [state, start, doer, where].join();
  const had = new Map(now.things.map((one) => [one.key, rowOf(one)]));
  const cost = (day: Day, more: ReturnType<typeof measure>) =>
    temper.weigh(more) +
    TOO_MANY * extra(job, day) +
    CHANGED * day.things.filter((one) => had.get(one.key) !== rowOf(one)).length;
  // "Fewer" is not worth a dinner without a word. Whoever says a name or a number has said what it is worth.
  const least = whom.fewer && whom.most === null && !leftOut(now, whom).length ? 2 : 3;
  const gone = (day: Day) => day.things.filter((one) => isGivenUp(now, one, least));
  const works = (day: Day) => !missing(job, day).length && !notDone(now, day, text);
  const isAsSaid = (day: Day) => !extra(job, day) && works(day);
  if (!changes(now, from.day).length && isAsSaid(now)) return { ...nothing(job), says: SO };

  const good = { cost, isGood: (day: Day) => isAsSaid(day) && !gone(day).length };
  const value = (day: Day) => cost(day, measure(real, day));
  const isFree = ({ pulls }: { pulls: Pull[] }) => pulls.every(can);
  type Way = { day: Day; pulls: Pull[] };
  const near = (nearby(real, from.day, good, 3) as Way[]).find(isFree);
  const spared = leftOut(now, whom).map((who) => ({ kind: "spare" as const, who }));
  const far = afresh(real, withWishes(job.asked, spared), good) as Way | null;
  const isFar = far && isFree(far) && (!near || value(far.day) + NEW_PLAN < value(near.day));
  // Nobody asks one more than they said without a word. Now and then the levers make more of such a day than was looked for.
  const better = { cost, isGood: (day: Day) => extra(job, day) < extra(job, now) && works(day) };
  const others = (far && isFar) || near ? [] : (nearby(real, now, better, 24) as Way[]).filter(isFree);
  const found = isFar ? far : (near ?? others.find(({ day }) => good.isGood(day)));
  if (found)
    return {
      ...{ day: found.day, changed: true, offers: [], isAfresh: isFar ? true : !!near && from.isAfresh },
      pulls: isFar || !near ? found.pulls : [...from.pulls, ...found.pulls],
      says: doneAloud(changes(now, found.day)),
    };

  // Nobody gives up what the day is about without a word either.
  const offers = new Map<string, Offer>();
  let price: string | null = null;
  for (const { day, pulls } of others) {
    const less = list(gone(day).map(nameThing));
    if (less && !extra(job, day)) price ??= less;
    const says = asksOnly(day, asked(real, day));
    if (pulls.length <= LEVERS_PER_OFFER && !offers.has(says) && offers.size < 2)
      offers.set(says, { says: `${says}${less && `, without ${less}`}`, pulls: pulls as Offer["pulls"] });
  }
  const why = price ? `It only works without ${price}.` : noSuchDay(real, now, whom);
  return { ...nothing(job), says: cantAloud(why), offers: [...offers.values()] };
}
/** What matters this much and does not happen any more. What the day is about stays yours when it was. */
const isGivenUp = (now: Day, one: Day["things"][number], least: number) =>
  one.weight >= least &&
  now.things.some(
    (was) =>
      was.key === one.key &&
      was.state === "on" &&
      (one.state !== "on" || (one.weight === 3 && was.doer === "you" && one.doer !== "you")),
  );
