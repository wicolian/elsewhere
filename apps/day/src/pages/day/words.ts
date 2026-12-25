import { list, nameOf, type Change, type Day } from "day-rules";
import type { Plan } from "../../live/types";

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

const LOUD: Change["kind"][] = ["handed", "split", "online", "home", "moved", "later", "dropped"];

const SHOWN = 2;

/** The two changes that set a plan apart from the other seven, and how many there are besides. */
export function gist(plan: Plan, plans: Plan[]): string {
  const same = (a: Change, b: Change) => a.kind === b.kind && a.thing === b.thing;
  const shared = (one: Change) =>
    plans.filter((other) => other.changes.some((change) => same(change, one))).length;
  const loud = (change: Change) => (LOUD.indexOf(change.kind) + LOUD.length + 1) % (LOUD.length + 1);
  const says = [...plan.changes]
    .sort((a, b) => shared(a) - shared(b) || loud(a) - loud(b))
    .slice(0, SHOWN)
    .map((change) => change.says);
  const rest = plan.changes.length - says.length;
  return [...says, ...(rest > 0 ? [`And ${rest} more.`] : [])].join(" ");
}

const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
/** A number at the start of a sentence. */
export const count = (n: number) => NUMBERS[n] ?? String(n);

export const MADE_BY: Record<Plan["by"], string> = {
  ai: "An AI made this one. The checker found nothing wrong with it.",
  helped: "An AI started this one and plain rules finished it. The checker found nothing wrong with it.",
  rules: "Plain rules made this one, without an AI. The checker found nothing wrong with it.",
};
