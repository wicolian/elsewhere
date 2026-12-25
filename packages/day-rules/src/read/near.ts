import { kindOf } from "../kinds.ts";
import type { Minute } from "../types.ts";
import type { PartOfDay } from "./halves.ts";

/** A time that hangs on something else: "after lunch", "before the school run", "first thing", "tonight". */
export type Near =
  | {
      how: "after" | "before";
      /** The words for the other thing. Null: the one said just before. */ what: string | null;
    }
  | { how: "first" }
  /** "In the morning" */
  | { how: "in"; part: PartOfDay }
  /** People who say "tonight" mean about then. */
  | { how: "about"; start: Minute; end: Minute | null };

const at = (hour: number) => hour * 60;
const ABOUT: readonly (readonly [RegExp, Near])[] = [
  [/\bfirst thing(?: in the morning)?\b/i, { how: "first" }],
  [/\ball morning\b/i, { how: "about", start: at(9), end: at(12) }],
  [/\ball afternoon\b/i, { how: "about", start: at(13), end: at(17) }],
  [/\ball (?:evening|night)\b/i, { how: "about", start: at(18), end: at(22) }],
  [/\ball day\b/i, { how: "about", start: at(9), end: at(17) }],
  [/\b(?:at lunch ?time|over lunch)\b/i, { how: "about", start: at(12.5), end: null }],
  [/\b(?:tonight|this evening|in the evening)\b/i, { how: "about", start: at(19), end: null }],
];
const IN_PART =
  /\b(?:(?:some ?time |later |at some point )?(?:in|during) the|this|(?:mid|late)[ -]?) ?(?<part>morning|afternoon)\b/i;
/** Not "get Sam from after school club". */
const BESIDE =
  /(?<!\b(?:from|at|to|the|look|looks|looking) )\b(?:straight |right |just )?(?<how>after|before)(?:wards)?(?: (?:the |my |our )?(?<what>[\p{L}' -]+))?$/iu;

/** What is left of the words when the time is taken out, and that time. */
export function nearIn(words: string): { near: Near; rest: string } | null {
  const said = words.replace(/\s+/g, " ").replace(/[\s,.;:!?]+$/, "");
  for (const [pattern, near] of ABOUT)
    if (pattern.test(said)) return { near, rest: said.replace(pattern, " ") };
  const part = IN_PART.exec(said);
  if (part)
    return {
      near: { how: "in", part: part.groups!.part!.toLowerCase() as PartOfDay },
      rest: said.replace(IN_PART, " "),
    };
  const beside = BESIDE.exec(said);
  if (!beside) return null;
  const what = beside.groups!.what ?? null,
    isThat = what === null || /^(?:that|this|it|then)$/i.test(what);
  return {
    near: { how: beside.groups!.how!.toLowerCase() as "after" | "before", what: isThat ? null : what },
    rest: said.slice(0, beside.index),
  };
}

/** "Work" is the shift, and "the school run" the one they wrote down. */
export function isCalled(what: string, title: string): boolean {
  const low = title.toLowerCase(),
    kind = kindOf(what);
  if (/^(?:work|office)$/i.test(what)) return /\b(?:work|office|shift)\b/.test(low);
  return (
    what
      .toLowerCase()
      .split(" ")
      .every((word) => low.includes(word)) ||
    (kind !== null && kindOf(title) === kind)
  );
}
