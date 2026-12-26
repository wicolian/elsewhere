// "Move the dentist to 4 and send Leo to school" is two wishes. Here they are taken apart, so that each is done or answered by
// itself. What does not stand on its own stays with what was said before it: the model reads that in one go, as ever.
import { hourNotIn, inside, upper } from "day-rules";
import type { Block, Day } from "day-rules";
import { flat, HOWS, thingsIn } from "./plain";
import { low } from "./rules";

/** More than this in one message, and the last ones stay together. */
export const PARTS = 4;

const NEXT =
  /\s*[,;.!?\n]+(?:\s+|$)(?:(?:and|but|also|then|plus)\s+)*|\s+(?:(?:and|but|also|then|plus)\s+)+|\s*[&+]\s*/gi;
const POLITE = /^(?:(?:please|pls|also|then|so|ok|okay|oh|hey|hi|and|but|just|maybe|now)\b[,\s]*)+/i;
/** How a wish begins. */
const BEGINS =
  /^(?:(?:can|could|would|should) (?:you|we|i)(?: please)? |i(?:'d| would)? (?:want|need|like|love) (?:you )?(?:to )?|let's |let us )?(?:move|put|push|shift|change|set|make|cancel|skip|drop|scrap|call|get|postpone|remove|forget|send|bring|take|let|have|ask|give|do|don't|do not|never|no|not|without|go|keep|leave|add|book|buy|order|walk|shorten|cut|start|finish|pick|collect|find|invite|swap|tell|text|can|could|should|i'll|i will|i do|revise|practi[sc]e|eat|run|order|pay|clean|visit|meet|see)\b/;
/** Whatever comes after one of these explains what was said, and is no wish. */
const EXPLAINS = /\b(?:because|since|so that|if|unless|while|when|until)\b/;
/** "Move it to 4" is about what was said before. */
const POINTS_BACK = /\b(?:it|that|this|them|him|her|there)\b/;
const AFTER = /\b(?:another day|some other day|tomorrow|next week|not today|online|at home|later|earlier)$/;
const CALLED_OFF = /^(?:cancel|skip|drop|scrap|remove|postpone|no)\b/;

/** Every wish in what they say, in their words. One: there is nothing to take apart. */
export function partsOf(day: Day, text: string): string[] {
  type Piece = { says: string; from: number; to: number };
  const pieces: Piece[] = [];
  let from = 0;
  for (const cut of [...text.matchAll(NEXT), null]) {
    const to = cut ? cut.index : text.length,
      says = text.slice(from, to).trim();
    if (/[\p{L}\d]/u.test(says)) pieces.push({ says, from, to });
    from = cut ? cut.index + cut[0].length : to;
  }
  const parts: Piece[] = [];
  for (const [i, piece] of pieces.entries()) {
    const before = parts.at(-1),
      says = piece.says.replace(POLITE, "").trim();
    if (!says) continue;
    const whole = before && standsAlone(day, says, before.says, pieces[i + 1]?.says);
    if (!before || (whole && parts.length < PARTS)) parts.push({ ...piece, says: whole || says });
    else Object.assign(before, { says: text.slice(before.from, piece.to).trim(), to: piece.to });
  }
  // "Swimming and lunch another day": the first of the two leans on the second.
  const [first, second] = parts;
  if (first && second && isBare(day, first.says)) {
    const after = AFTER.exec(flat(second.says));
    if (!after) return [text];
    first.says += ` ${after[0]}`;
  }
  return parts.length > 1 ? parts.map(({ says }) => says) : [text];
}

/** A thing, and nothing about what should become of it. */
const isBare = (day: Day, says: string) =>
  thingsIn(day, says).length > 0 && !BEGINS.test(flat(says)) && !isAbout(day, says);
const isAbout = (day: Day, says: string) =>
  HOWS.some(([, how]) => how.test(flat(says))) || hourNotIn({ ...day, things: [] }, says) !== null;

/** This as a wish of its own, or null when it belongs to the one before. */
function standsAlone(day: Day, says: string, before: string, next: string | undefined): string | null {
  const low = flat(says),
    isThing = thingsIn(day, says).length > 0;
  const isNamed = isThing || day.people.some(({ name }) => ` ${low} `.includes(` ${flat(name)} `));
  if (EXPLAINS.test(flat(before)) || (POINTS_BACK.test(low) && !isNamed)) return null;
  // "Can Sam walk the dog and Noor do the check-in?"
  const who = day.people.find(({ name, role }) => role === "adult" && low.startsWith(`${flat(name)} `));
  if (who && isThing) return /^(?:can|could) /.test(flat(before)) ? `can ${says}` : says;
  if (BEGINS.test(low) && /\s/.test(low)) return says;
  if (isNamed && isAbout(day, says)) return says;
  if (!isThing) return null;
  // "Skip the dentist and lunch"
  const off = CALLED_OFF.exec(flat(before).replace(POLITE, ""))?.[0];
  return off && !next ? `${off} ${says}` : null;
}

const WHERE = "(?<where>(?:back )?to .+|\\p{L}+ing(?: .+)?|out)";
const GOES = (who: string) => [
  new RegExp(`\\b(?:send|take|bring|drive|get|let|have) ${who} (?:go )?${WHERE}$`, "u"),
  new RegExp(`^(?:can|could|should|may|let) ${who} go ${WHERE}$`, "u"),
];
const YOU_GO = new RegExp(
  `^(?:(?:can|could|should) i |i(?:'ll| will|'d like to| want to| need to)? |let me )?go ${WHERE}$`,
  "u",
);
const BY_THE_WAY = /\s+(?:please|pls|today|now|then|instead|again|after all|for (?:the|a) .+|at \d.*)$/;

/**
 * "Send Leo to school", when Leo has a fever and stays at home. No lever does that, so a model would try one that has nothing to
 * do with it and tell you why that did not work. The day itself knows why. `who`: whom it is about.
 */
export function cantGo(day: Day, text: string): { who: string; says: string } | null {
  let said = flat(text)
    .replace(POLITE, "")
    .replace(/[\s?!.]+$/, "");
  for (let was = ""; was !== said;) said = (was = said).replace(BY_THE_WAY, "");
  for (const { key, name, role } of day.people) {
    if (role === "desk") continue;
    const all = role === "you" ? [YOU_GO] : GOES(flat(name).replace(/[^\p{L}\d' -]/gu, "."));
    const where = all.map((one) => one.exec(said)?.groups?.where).find(Boolean);
    const block = where && day.blocks.find((one) => one.who === key && isForToday(day, one));
    if (!block || flat(where).includes(flat(block.where!))) continue;
    const as = asWritten(text, where.replace(/^back /, ""));
    const ill = / (?:has|have) (?<what>an? .+?|food poisoning)\.?$/.exec(block.why)?.groups?.what;
    const cant = `${upper(inside(name))} can’t go ${as}`;
    return { who: key, says: ill ? `${cant} with ${ill}.` : `${cant}: ${low(day, block.why)}` };
  }
  return null;
}
/** They have to be somewhere, from now until the evening is over. */
const isForToday = (day: Day, { where, from, until }: Block) =>
  where !== null && from <= Math.max(day.minute, 12 * 60) && until >= 22 * 60;
/** In their own letters: "Porto", and not "porto". */
function asWritten(text: string, said: string) {
  const at = flat(text).indexOf(said);
  return at < 0 ? said : text.slice(at, at + said.length);
}

/** Which things a wish about this person is about: whoever wants Leo out of the house wants somebody else to look after Leo. */
export const thingsWith = (day: Day, who: string): string[] =>
  day.things
    .filter(
      ({ state, light, doer, with: others }) =>
        state === "on" && (doer === who || (light && others.includes(who))),
    )
    .map(({ key }) => key);
