import { inside, list, nameOf, type Day, type ToTell } from "day-rules";
import { once } from "../../../convex/same";
import { apart, count } from "../../../convex/phone/wording";
import type { Letter, Plan } from "../../live/types";

export { count };

/** "Asks Dad and Jo. You tell the client.", or who only gets told when nobody has to say yes. */
export function people(day: Day, { letters }: Plan, yours: ToTell[]): string {
  const names = (asks: boolean) =>
    list(letters.filter((letter) => letter.asks === asks).map((letter) => inside(nameOf(day, letter.to))));
  const [asks, tells] = [names(true), names(false)];
  const you = yours.length ? ` You tell ${list([...new Set(yours.map(({ who }) => who))])}.` : "";
  if (!asks && !tells && !you) return "Nobody has to know.";
  return `${asks ? `Asks ${asks}.` : `Asks nobody.${tells && ` Tells ${tells}.`}`}${you}`;
}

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

/** "“Free evening” and “People first” come to the same day." Three names in a row are more than anybody reads. */
export const agree = (same: Plan[]) => {
  if (!same.length) return null;
  const who =
    same.length > 2 ? `${count(same.length)} more planners` : list(same.map(({ name }) => `“${name}”`));
  return `${who} ${same.length === 1 ? "comes" : "come"} to the same day.`;
};

const SHOWN = 2;

/** The two changes that set a plan apart from the others, and how many there are besides. */
export function gist(plan: Plan, plans: Plan[]): string {
  const all = plans.map(({ changes }) => changes);
  const says = apart(plan.changes, all)
    .slice(0, SHOWN)
    .map((change) => change.says);
  const rest = plan.changes.length - says.length;
  return [...says, ...(rest > 0 ? [`And ${rest} more.`] : [])].join(" ");
}

export const MADE_BY: Record<Plan["by"], string> = {
  ai: "An AI made this one.",
  helped: "An AI started this one and plain rules finished it.",
  rules: "Plain rules made this one, without an AI.",
};
