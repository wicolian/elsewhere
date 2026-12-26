// What a planner was asked for, and what became of it. The rules and the model both work on this.
import { TEMPERS } from "day-rules";
import type { Day, TemperKey } from "day-rules";
import type { Id } from "../_generated/dataModel";
import type { Pull } from "../crew";
import { cantAloud } from "./aloud";
import type { Fresh } from "./heard";
import type { Offer } from "./rules";
import type { Whom } from "./whom";

/** What the desk hands over. `not`: what somebody has said no to, `titles`: only to these, null: to everything. */
export type Began = {
  agent: Id<"agents">;
  temper: TemperKey;
  text: string;
  real: Day;
  now: Day;
  not: { who: string; titles: string[] | null }[];
  /** This plan, and what they have asked to stay as it is there. null: nothing. */
  held: Day | null;
};
/** `asked`: the day before any plan, with what they have just asked for, when the rules know such a wish. */
export type Job = Began & { asked: Day; whom: Whom | null };
/** What became of it: the day in this plan now, and what to say about it. */
export type Did = {
  day: Day;
  pulls: Pull[];
  isAfresh: boolean;
  says: string;
  changed: boolean;
  offers: Offer[];
  /** What they said counts from now on, when more than one part of it was looked at. */
  heard?: Fresh;
  /** Why it was not done, in the reason's own words. Not there when it was, or when there was nothing to do. */
  no?: string;
};

/** Not done: why, and what does work. */
export const cant = (job: Job, no: string | undefined, offers: Offer[]): Did => ({
  ...nothing(job),
  ...{ offers, no: no ?? "", says: cantAloud(no) + (offers.length ? "" : ` ${NOTHING_ELSE}`) },
});
/** Said when everything we could offer instead was tried too. */
export const NOTHING_ELSE = "I found nothing else that works.";

export const SO = "This plan does that already.";
export const nothing = ({ now }: Job): Did => ({
  ...{ day: now, pulls: [], isAfresh: false, says: "", changed: false, offers: [] },
});
export const mayIn = ({ temper, not, now }: Job) => ({
  temper: TEMPERS.find(({ key }) => key === temper)!,
  can: ({ args }: Pick<Pull, "args">) => !saidNo(not, now, args),
});
/** They said no to this before, so nobody asks them again. */
export const saidNo = (not: Began["not"], day: Day, args: Pull["args"]) => {
  const title = day.things.find(({ key }) => key === args.thing)?.title;
  return !!title && not.some(({ who, titles }) => who === args.to && (titles?.includes(title) ?? true));
};
