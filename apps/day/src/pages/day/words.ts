import { once } from "../../../convex/same";
import { count } from "../../../convex/phone/wording";
import type { Letter, Plan } from "../../live/types";

export { count };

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

/**
 * The days to choose from. The order changes once, when all are done: moving targets are hard to read and harder to
 * tap. From then on a day that several planners came to is there once.
 */
export function daysOf(plans: Plan[]): { plan: Plan; same: Plan[] }[] {
  if (plans.some(({ doing }) => doing !== null)) return plans.map((plan) => ({ plan, same: [] }));
  const best = [...plans].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  return once(best, ({ shape }) => shape);
}

/** Who made a plan. A run that was recorded is never passed off as one that happened just now. */
export function madeBy({ by, earlier }: Pick<Plan, "by" | "earlier">): string {
  if (by === "rules") return "Planned by rules.";
  const who = earlier ? earlier.model : "An AI",
    when = earlier ? ` on ${dateOf(earlier.on)}, and you see that run again` : "";
  return by === "ai" ? `${who} made this one${when}.` : `${who} started this one${when}. Rules finished it.`;
}
/** "2026-12-26" as "26 December". */
const dateOf = (on: string) =>
  new Date(`${on}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
