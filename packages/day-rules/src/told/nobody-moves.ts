import type { Firm, Person } from "../types.ts";

/**
 * What nobody moves for you, and what you do not miss for a haircut: you have waited months for the surgery, and the court
 * does not wait. All of it is yours to change, but only when you say so.
 */
const NOBODY_MOVES =
  /\b(?:surger(?:y|ies)|operation|chemo(?:therapy)?|radiotherapy|dialysis|transplant|biopsy|(?:cardio|onco|neuro)log(?:y|ist)|mri|ct scan|hospital scan|scan|c-section|court|tribunal|jury|hearing|custody|inquest|exams?|finals|viva|thesis defen[cs]e|dissertation defen[cs]e|driving test|citizenship|naturali[sz]ation|visa (?:appointment|interview)|embassy|funeral|cremation|burial|wake|wedding|ceremony|christening|baptism|bar mitzvah|bat mitzvah|graduation|flight|fly|flying|job interview|parents?['’]? evening|parent[- ]teacher|eviction|closing on the house|completion day)\b/i;
/** Getting ready for it, or something of it that you do any time. */
const ONLY_NEAR =
  /\b(?:pack|packing|revis\w+|study\w*|prep\w*|practi[sc]e|book|buy|collect|pick up|drop|order|check.?in|dress|suit|cake|flowers|bouquets?|wreath|deliver\w*|gift|present|card|results|notes|form|paperwork|rehears\w*|plan(?:ning)?|edit\w*|photos?|email|call|about)\b/i;
/** The surgery where the doctor sits is a place, and you take somebody else to theirs. */
const PLACE = /\b(?:at|to|from) (?:the )?(?:surgery|court|embassy)$/i;

/** The doors open for everybody who has a ticket. */
const SHOWTIME = /^(?:doors(?: open)?|(?:we )?play|showtime)$/i;

export const nobodyMoves = (title: string) =>
  SHOWTIME.test(title) || (NOBODY_MOVES.test(title) && !ONLY_NEAR.test(title) && !PLACE.test(title));

/** For a thing nobody moves: when it is, that it happens, and that it is you. A child has to be brought, and so has Mum who is not well: anybody can do that. */
export const firmly = (firm: readonly Firm[], others: readonly Person[]): Firm[] => [
  ...new Set<Firm>([
    ...firm,
    "time",
    "today",
    ...(others.some(({ role, helps }) => role === "child" || helps === false) ? [] : ["who" as const]),
  ]),
];
