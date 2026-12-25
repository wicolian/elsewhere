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

export const messages = (n: number) =>
  n === 0 ? "No messages to send." : n === 1 ? "Sends 1 message." : `Sends ${n} messages.`;

const LOUD: Change["kind"][] = ["handed", "split", "online", "home", "moved", "later", "dropped"];

/** The two changes that set a plan apart from the other seven. */
export function gist(plan: Plan, plans: Plan[]): string {
  const same = (a: Change, b: Change) => a.kind === b.kind && a.thing === b.thing;
  const shared = (one: Change) =>
    plans.filter((other) => other.changes.some((change) => same(change, one))).length;
  const loud = (change: Change) => (LOUD.indexOf(change.kind) + LOUD.length + 1) % (LOUD.length + 1);
  return [...plan.changes]
    .sort((a, b) => shared(a) - shared(b) || loud(a) - loud(b))
    .slice(0, 2)
    .map((change) => change.says)
    .join(" ");
}
