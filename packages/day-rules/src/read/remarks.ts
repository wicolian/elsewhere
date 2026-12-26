import { kindOf } from "../kinds.ts";
import type { Firm } from "../types.ts";
import { findAll, flat } from "./text.ts";
import type { Span } from "./text.ts";

/** What somebody adds about a thing they have just named. miss: they have to be there. move: its time stays. matters: it waited long enough. */
export type Remark = Span & { means: "miss" | "move" | "matters" };

const THEN = "(?=\\s*(?:$|[,.;:!?()\\[\\]\\n]|-\\s|(?:and|then|but|so|or|because)\\b))",
  I =
    "(?:(?:which|that|and|but|so|i|we|it|really|absolutely|just|simply|literally|definitely|honestly|still)\\s+)*",
  CANT = "(?:can['’]?t|cannot|can not|mustn['’]?t|must not|not allowed to)",
  IT = "(?:\\s+(?:it|this|that|this one|that one))",
  EVER = "(?:\\s+(?:again|at all|for anything|for the world|no matter what|whatever happens))?",
  TIMES = "(?:once|twice|(?:two|three|four|five|six|\\d+|a few|several|many|so many) times)";
const HOUR = "(?:\\d|\\d ?[ap]\\.?m\\.?|noon|midday|o['’]?clock)";
const REMARK = new RegExp(
  [
    `\\b(?<lead>${I})${CANT} (?:(?<miss>miss|skip)|move|change|reschedule|postpone|shift|be (?:moved|changed|rescheduled|late))(?<it>${IT})?${EVER}${THEN}`,
    `\\b(?<sure>(?:not to be missed|unmissable)|(?:it['’]?s )?(?:set in stone|non[- ]negotiable|immovable)|(?:it['’]?s |that['’]?s )?(?:the |her |his |their )?only (?:time|slot|chance|day)(?: (?:this|all) (?:week|month|year))?|(?:(?:and|which|but|so) )*i(?:['’]?ve)? promised(?: (?:her|him|them))?|(?:and )*i (?:really )?(?:want|have) to be there)${THEN}`,
    `(?<=${HOUR}[\\s,]*)\\b(?<sharp>sharp|on the dot|prompt)${THEN}`,
    `\\b(?<moved>(?:(?:which|that|and|but|i|i['’]?ve|we|we['’]?ve|it['’]?s|it|they|they['’]?ve|have|has|had|been|was|got|already)\\s+)*(?:moved|pushed|postponed|rescheduled|cancell?ed|put off|bumped|changed|delayed)(?:\\s+(?:it|this|that|back|off|already))*\\s+${TIMES}(?:\\s+(?:already|now|before|so far))*)${THEN}`,
    `\\b(?<waited>(?:(?:which|that|and|i|i['’]?ve|we|we['’]?ve|have|been)\\s+)*wait(?:ed|ing) (?:for )?(?:(?:two|three|four|five|six|\\d+|a few|several) )?(?:weeks|months|years|ages|forever)(?: for${IT})?)${THEN}`,
  ].join("|"),
  "g",
);
const AFTER_A_TIME = /(?:\d|\d ?[ap]\.?m\.?|noon|midday|o['’]?clock)[\s,]*$/,
  STARTS = /(?:^|[,.;:!?()[\]\n-])\s*$/;

/** "Recital 5pm, can't miss it", "dentist, moved twice already": not a thing, and not news. */
export function remarksIn(text: string): Remark[] {
  const low = flat(text),
    found: Remark[] = [];
  for (const m of findAll(low, REMARK)) {
    const g = m.groups!,
      before = low.slice(0, m.from);
    if (!g.moved && !g.waited && !g.sure && !g.sharp && !isAboutAThing(before, g)) continue;
    const isInBrackets = /\(\s*$/.test(before) && /^\s*[!.]*\s*\)/.test(low.slice(m.to));
    const means =
      g.moved || g.waited
        ? "matters"
        : g.miss || /miss|promised|be there/.test(g.sure ?? "")
          ? "miss"
          : "move";
    found.push(
      isInBrackets
        ? { from: before.lastIndexOf("("), to: low.indexOf(")", m.to) + 1, means }
        : { from: m.from, to: m.to, means },
    );
  }
  return found;
}

/** "Sam can't move it" is about Sam, and "I hurt my back and can't move" is about you. */
function isAboutAThing(before: string, g: Record<string, string | undefined>): boolean {
  if (/\(\s*$/.test(before) || AFTER_A_TIME.test(before)) return g.it !== undefined || !/\bi\b/.test(g.lead!);
  if (!g.it) return false;
  return STARTS.test(before) || /\b(?:i|we|which|that)\b/.test(g.lead!) || kindOf(lastBit(before)) !== null;
}
const lastBit = (before: string) =>
  before
    .split(/[,.;:!?()\n]/)
    .at(-1)!
    .trim();

/** The text without its remarks. Everything else stays where it is. */
export const withoutRemarks = (text: string, remarks: readonly Remark[]) =>
  remarks.reduce((left, { from, to }) => left.slice(0, from) + " ".repeat(to - from) + left.slice(to), text);

type Told = { firm: Firm[]; weight: 1 | 2 | 3; sure?: true };
/** What a remark makes of its thing. Whatever you can't miss is yours, at that time, today, and nobody goes for you. */
export function remarked<T extends Told>(thing: T, means: Remark["means"]): T {
  if (means === "matters") return { ...thing, weight: thing.weight === 1 ? 2 : 3 };
  const firm: Firm[] = means === "miss" ? ["time", "today", "who"] : ["time", "today"];
  return {
    ...thing,
    ...(means === "miss" ? { weight: 3 } : {}),
    firm: [...new Set([...thing.firm, ...firm])],
    sure: true,
  };
}
