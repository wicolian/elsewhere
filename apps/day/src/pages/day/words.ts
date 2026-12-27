import { count } from "../../../convex/phone/wording";
import { inside, list, nameOf, waitsFor, type Day } from "day-rules";
import type { DayState, Letter, Plan } from "../../live/types";

export { count };

/** Who can't, in the words that stand above the next eight. */
export const refusal = (name: string, refused: string[]) =>
  refused.length ? `${name} can’t do this: ${list(refused)}.` : `${name} can’t.`;

/** Our mail could not bring it, or we can't tell. So it comes back to you. */
export const isStuck = (mail: Letter["mail"]) => mail === "unsure" || mail === "failed";

/** It waits for you to send it on. */
export const isYours = ({ state, mail, passed }: Letter) =>
  state === "sent" && !passed && (mail === null || isStuck(mail));

const names = (day: Day, who: string[]) => list(who.map((one) => inside(nameOf(day, one))));
/** "Once Vik says yes": this message is only true then, so it is not for sending yet. Null when it is. */
export function once(
  day: Day,
  letters: readonly Letter[],
  one: { to: string | null; about: readonly string[]; asks?: boolean },
): string | null {
  const who = waitsFor(day, letters, one);
  return who.length ? `Once ${names(day, who)} ${who.length > 1 ? "say" : "says"} yes` : null;
}
/** First whoever has to say yes, then whoever only hears of it, and last whoever has to wait for one of them. */
export function inOrder(day: Day, letters: readonly Letter[]): Letter[] {
  const rank = (one: Letter) => (once(day, letters, one) ? 2 : one.asks ? 0 : 1);
  return letters.toSorted((a, b) => rank(a) - rank(b));
}

/** What is on the day and nobody has agreed to yet, with who still has to: "if Vik says yes". */
export function notAgreed({ day, letters }: Pick<DayState, "day" | "letters">): Map<string, string> {
  const open = letters.filter(({ asks, state }) => asks && (state === "sent" || state === "held"));
  return new Map(
    day.things.flatMap(({ key }): [string, string][] => {
      const who = open.filter(({ about }) => about.includes(key)).map(({ to }) => to);
      return who.length ? [[key, `if ${names(day, who)} ${who.length > 1 ? "say" : "says"} yes`]] : [];
    }),
  );
}

/** On a sample day the app sends and answers. On your own day your mail does, or you pass each message on yourself. */
export const messages = (n: number, sends: boolean, yours: number) =>
  n === 0
    ? yours
      ? "No message goes out."
      : "Nobody has to be told."
    : `${sends ? "Sends " : ""}${n} ${n === 1 ? "message" : "messages"}${sends ? "" : " for you to send"}.`;

/** Above the plan we would keep. Nothing is "fixed" while something is open, and what is open stands under it. */
export const headline = ({ unsolved, unkept }: Pick<Plan, "unsolved" | "unkept">, isTyped = false) => {
  const open = unsolved.length + unkept.filter(({ never }) => !never).length;
  return open
    ? `${count(open)} ${open === 1 ? "thing is" : "things are"} still open.`
    : isTyped
      ? // Somebody may have died in it, and nothing saves that day.
        "This gets you through the day."
      : "This can save your day.";
};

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

/** Who made a plan. A run that was recorded is never passed off as one that happened just now. */
export function madeBy({ by, earlier, mind }: Pick<Plan, "by" | "earlier" | "mind">): string {
  if (by === "rules") return "Fixed rules made this plan, no AI.";
  const who = earlier?.model ?? mind,
    when = earlier ? ` on ${dateOf(earlier.on)}, and you see that run again` : "",
    did = `An AI ${by === "ai" ? "made" : "began"} this plan${who ? ` (${who})` : ""}${when}.`;
  return by === "ai" ? did : `${did} Fixed rules finished it.`;
}
/** "2026-12-26" as "26 December". */
const dateOf = (on: string) =>
  new Date(`${on}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** `isAll`: a no to everything, and not only to one thing. */
export type Refusal = { who: string; says: string; isAll: boolean };
/**
 * What a planner is doing, after somebody said that they can't. It goes one step at a time, and until the last one the old hours
 * of whoever said no are still in its copy. Nobody reads that they do it after all.
 */
export function doingWithout(doing: string | null, name: string): string | null {
  if (!doing) return doing;
  const rest = doing
    .split(/(?<=\.) /)
    .filter((one) => !new RegExp(`^${name} (?!waits|happens)\\w+s\\b`).test(one));
  return rest.join(" ") || `Looking for somebody instead of ${name}`;
}
