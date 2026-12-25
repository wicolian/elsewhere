import { list, nameOf, type Day } from "day-rules";
import { apart } from "../../../convex/telling";
import type { Plan } from "../../live/types";

export { count } from "../../../convex/telling";

/** "The dentist" in the middle of a sentence. */
export const inside = (name: string) => name.replace(/^The /, "the ");

/** "Asks Dad and Jo.", or who only gets told when nobody has to say yes. */
export function people(day: Day, { letters }: Plan): string {
  const names = (asks: boolean) =>
    list(letters.filter((letter) => letter.asks === asks).map((letter) => inside(nameOf(day, letter.to))));
  const [asks, tells] = [names(true), names(false)];
  if (!asks && !tells) return "Nobody has to know.";
  return asks ? `Asks ${asks}.` : `Asks nobody. Tells ${tells}.`;
}

/** On a sample day the app sends and answers. On your own day your mail does, or you pass each message on yourself. */
export const messages = (n: number, sends: boolean) =>
  n === 0
    ? "Nobody has to be told."
    : `${sends ? "Sends" : "Gets you"} ${n} ${n === 1 ? "message" : "messages"}${sends ? "" : " ready to send"}.`;

/** The two changes that set a plan apart from the other seven. */
export const gist = (plan: Plan, plans: Plan[]) =>
  apart(
    plan.changes,
    plans.map(({ changes }) => changes),
  )
    .slice(0, 2)
    .map((change) => change.says)
    .join(" ");

export const MADE_BY: Record<Plan["by"], string> = {
  ai: "An AI made this one. The checker found nothing wrong with it.",
  helped: "An AI started this one and plain rules finished it. The checker found nothing wrong with it.",
  rules: "Plain rules made this one, without an AI. The checker found nothing wrong with it.",
};
