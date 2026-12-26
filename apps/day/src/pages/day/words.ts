import { inside, list, nameOf, type Day, type ToTell } from "day-rules";
import { once } from "../../../convex/same";
import { apart, count } from "../../../convex/phone/wording";
import type { Letter, Plan } from "../../live/types";

export { count };

/**
 * "Asks Dad and Jo. You tell the client.", or who only gets told when nobody has to say yes. Whoever you want left alone is
 * given nothing to do. They still have to agree when lunch with them moves.
 */
export function people(day: Day, { letters }: Plan, yours: ToTell[]): string {
  const isSpared = (who: string) => !!day.wishes?.some((wish) => wish.kind === "spare" && wish.who === who);
  const namesOf = (all: Letter[]) => list(all.map(({ to }) => inside(nameOf(day, to))));
  const spared = letters.filter(({ to, asks }) => asks && isSpared(to)),
    others = letters.filter((letter) => !spared.includes(letter));
  const asks = namesOf(others.filter((letter) => letter.asks)),
    tells = namesOf(others.filter((letter) => !letter.asks));
  const hear = spared.length
    ? ` ${list(spared.map(({ to }, i) => (i ? inside(nameOf(day, to)) : nameOf(day, to))))} ${spared.length > 1 ? "have" : "has"} nothing to do, only a change to agree to.`
    : "";
  const you = yours.length ? ` You tell ${list([...new Set(yours.map(({ who }) => who))])}.` : "";
  if (!asks && !tells && !you && !hear) return "Nobody has to know.";
  return `${asks ? `Asks ${asks}.` : `Asks nobody.${tells && ` Tells ${tells}.`}`}${hear}${you}`;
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

/** Who made a plan. A run that was recorded is never passed off as one that happened just now. */
export function madeBy({ by, earlier }: Pick<Plan, "by" | "earlier">): string {
  if (by === "rules") return "Plain rules made this one, without an AI.";
  const who = earlier ? earlier.model : "An AI",
    when = earlier ? ` on ${dateOf(earlier.on)}, and you see that run again` : "";
  return by === "ai"
    ? `${who} made this one${when}.`
    : `${who} started this one${when}. Plain rules finished it just now.`;
}
/** "2026-12-26" as "26 December". */
const dateOf = (on: string) =>
  new Date(`${on}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
