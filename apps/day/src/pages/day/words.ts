import { count } from "../../../convex/phone/wording";
import type { Letter, Plan } from "../../live/types";

export { count };

/** Who can't, in the words that stand above the next eight. */
export const refusal = (name: string, isPart: boolean) =>
  isPart ? `${name} can only do some of it.` : `${name} can’t.`;

/** Our mail could not bring it, or we can't tell. So it comes back to you. */
export const isStuck = (mail: Letter["mail"]) => mail === "unsure" || mail === "failed";

/** It waits for you to send it on. */
export const isYours = ({ state, mail, passed }: Letter) =>
  state === "sent" && !passed && (mail === null || isStuck(mail));

/** On a sample day the app sends and answers. On your own day your mail does, or you pass each message on yourself. */
export const messages = (n: number, sends: boolean, yours: number) =>
  n === 0
    ? yours
      ? "No message goes out."
      : "Nobody has to be told."
    : `${sends ? "Sends" : "Gets you"} ${n} ${n === 1 ? "message" : "messages"}${sends ? "" : " ready to send"}.`;

/** All eight have finished and have been compared. Before that nobody can say which one is best. */
export const isCompared = (plans: Plan[]) =>
  plans.every(({ doing }) => doing === null) && plans.some(({ rank, failed }) => rank !== null || failed);

/** The one we would keep: the first that works and does all that was asked, or else the first that works. */
export function bestOf(plans: Plan[]): Plan | undefined {
  const works = plans
    .filter(({ failed, problems }) => !failed && !problems.length)
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  return works.find(({ unkept }) => unkept.every(({ never }) => never)) ?? works[0];
}

/** How many of the others came to the very same day. */
export const sameAs = (plan: Plan, plans: Plan[]) =>
  isCompared(plans) && plan.shape !== null
    ? plans.filter(({ key, shape }) => key !== plan.key && shape === plan.shape).length
    : 0;

/** Who made a plan. A run that was recorded is never passed off as one that happened just now. */
export function madeBy({ by, earlier, mind }: Pick<Plan, "by" | "earlier" | "mind">): string {
  if (by === "rules") return "Planned by rules.";
  const who = earlier ? earlier.model : (mind ?? "An AI"),
    when = earlier ? ` on ${dateOf(earlier.on)}, and you see that run again` : "";
  return by === "ai" ? `${who} made this one${when}.` : `${who} started this one${when}. Rules finished it.`;
}
/** "2026-12-26" as "26 December". */
const dateOf = (on: string) =>
  new Date(`${on}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
