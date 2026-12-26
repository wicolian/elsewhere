import { literal } from "./literal.ts";
import type { Block, Day, Person } from "./types.ts";

/** A day that is about somebody. */
const ABOUT =
  "birthday|b-?day|wedding|engagement|anniversary|graduation|christening|baby shower|hen (?:do|party|night)|stag (?:do|party|night)|retirement|leaving (?:do|party|drinks)|exams?|finals|driving test|job interview|operation|surgery|chemo|funeral";
const IS_ABOUT = new RegExp(`\\b(?:${ABOUT})\\b`, "i");

/**
 * Is today about this person? Nobody asks Jo to look after a child on Jo's own birthday.
 * "Birthday dinner for Jo", "Jo's exam" and "birthday lunch with Jo" are about Jo. "Birthday dinner for Mia with Jo" is not.
 */
export function isTheirDay(
  { things, blocks }: Pick<Day, "things" | "blocks">,
  { name, role }: Person,
): boolean {
  if (role !== "adult") return false;
  const them = `(?:the |your |my )?${literal(name.replace(/^(?:The|Your) /, ""))}`;
  const theirs = new RegExp(
    `(?<![\\p{L}\\p{N}])${them}(?:['’]s?(?![\\p{L}\\p{N}])|(?= (?:${ABOUT})\\b))|\\bfor ${them}(?![\\p{L}\\p{N}])`,
    "iu",
  );
  const along = new RegExp(`\\bwith ${them}(?![\\p{L}\\p{N}])`, "iu");
  const somebodys = /\bfor (?!lunch|dinner|breakfast|brunch|drinks|coffee)\S|\S['’]s?\s/i;
  return [...things.filter((t) => t.state !== "off").map((t) => t.title), ...blocks.map((b) => b.why)].some(
    (says) => IS_ABOUT.test(says) && (theirs.test(says) || (along.test(says) && !somebodys.test(says))),
  );
}

/** Kate from the video call may live anywhere. You know if she can wait for your plumber. A plan does not. */
const isOnlyOnline = ({ things }: Day, { key, role, side }: Person): boolean => {
  const theirs = things.filter((t) => t.doer === key || t.with.includes(key));
  return (
    role === "adult" &&
    side === "home" &&
    theirs.length > 0 &&
    theirs.every((t) => t.place === "online" && t.doer !== key)
  );
};
const farAway = ({ key }: Person): Block => ({
  key: `far-${key}`,
  who: key,
  from: 0,
  until: 48 * 60,
  where: "Somewhere else",
  why: "They may live anywhere.",
});

const known = new WeakMap<Day, Day>();
/** The same day for the planner, in which nobody from a call has to come over. */
export function withoutCallers(day: Day): Day {
  let same = known.get(day);
  if (!same) {
    const far = day.people.filter((p) => isOnlyOnline(day, p));
    same = far.length ? { ...day, blocks: [...day.blocks, ...far.map(farAway)] } : day;
    known.set(day, same);
  }
  return same;
}

const kept = new WeakMap<Day, Day>();
/** The same day for the planner, in which nobody is asked for a favour on their own day either. */
export function considerate(day: Day): Day {
  let same = kept.get(day);
  if (!same) {
    const celebrates = day.people.filter((p) => isTheirDay(day, p)),
      near = withoutCallers(day);
    same = celebrates.length
      ? {
          ...near,
          people: day.people.map((p) => (celebrates.includes(p) ? { ...p, saidNo: true as const } : p)),
        }
      : near;
    kept.set(day, same);
  }
  return same;
}
