import { kindOf } from "../kinds.ts";
import { isAction } from "../words.ts";
import { isDoneThere } from "./deadline.ts";
import type { PartOfDay } from "./halves.ts";
import { findAll, flat, inside, trim } from "./text.ts";
import type { Span } from "./text.ts";
import { isOnlyTimes, lengthsIn, timesIn } from "./times.ts";
import type { Time } from "./times.ts";

/** One stretch of text about one thing. */
export type Piece = Span & {
  /** What is said about it, without its time and its length. */
  words: string;
  time: Time | null;
  minutes: number | null;
  part: PartOfDay | null;
  /** "Morning:" stands before it, so that is when it is. */
  under: PartOfDay | null;
  /** "Then lunch": it comes right after the one before. */
  isNext: boolean;
  /** It begins a sentence, or goes back in time: "before that". */
  opens: boolean;
  /** A place that shuts then. */
  shuts?: true;
};

/** After any of these somebody goes on about something else. */
const BREAK = new RegExp(
  [
    "\\n+",
    ";",
    "(?<!\\b[ap]\\.m)[.!?]+(?=\\s|$)",
    ",(?!\\d{3}\\b|\\s*(?:at )?the (?:very )?latest\\b)",
    ":(?=\\s|$)",
    "\\s(?:[|+>]|/{1,2}|\\|\\|)\\s",
    "\\s*(?:-+>|=+>|→|»)\\s*",
    "\\s-\\s(?=\\D)",
    "[•·]",
    "\\bbut\\b",
    "\\bbecause\\b(?! of\\b)",
    // "Sam's birthday so dinner at 8", but not "3 or so" and not "so much"
    "(?<=\\w)(?<!\\bor) so (?!that\\b|much\\b|many\\b|far\\b|long\\b|\\d)",
  ].join("|"),
  "g",
);
const NEXT =
  "(?:and )?(?:then(?: (?:straight |right |just )?after that)?|(?:straight |right |just )?after(?: that|wards)|followed by|next(?! door))";
/** "Work until 12 then lunch then the gym" are three things. */
const BEFORE_NEXT = new RegExp(`(?<!\\b(?:and|then|straight|right|just))\\s(?=${NEXT}\\s+[a-z\\d])`, "g");
const GOES_BACK = /^\s*(?:(?:and|but) )?(?:before (?:that|this|then)|earlier)\b/;
const IS_NEXT = new RegExp(`^\\s*${NEXT}\\b`, "i");
const AND = /\b(?:and|plus|also)\b/g;
const HEADER = /^\s*(?:(?:in the|this|tomorrow|today)\s+)?(?<part>morning|afternoon|evening|night)\s*$/;
/** "3 calls today: 9.30 with Acme, 11 with Bolt." What follows are calls. */
const COUNTED =
  /^(?:so )?(?:i |i've |we |there are |there's )?(?:have |got |have got )?(?:a couple of|two|three|four|five|six|\d) (?<what>\w+?)s(?: (?:today|tomorrow|to do|booked|lined up))?$/;
const ONE_OF_THEM = /^(?:and )?(?:one )?(?:at )?\d[\d:.]*(?: ?[ap]m)? with\b/;
const GOES_ON = /^(?:with|w\/|at|in|near|on|for)\s(?!between\b|the meantime\b|there\b)/;
const WITH_A = /^(\s(?:from|at|in) [a-z]+(?: [a-z]+)?) with (?:a|an|one|two|my) /;
/** "At work for 1, finish at 9" */
const ENDS =
  /^(?:and |i |i'll )*(?:finish|finishing|finished|done|off|ends|ending|until|till|out)(?: work)?\s*$/;
const UNTIL_LATE = /\b(?:until|till) (?:late|whenever|the end|we drop)\b/g;

/** Cut at everything that ends a thought: a comma, a full stop, a new line, "then". */
export function clauses(low: string): Span[] {
  const found: Span[] = [];
  let from = 0;
  const cut = (to: number, next: number) => {
    found.push(trim(low, { from, to }));
    from = next;
  };
  for (const m of findAll(low, BREAK)) {
    const before = { from, to: m.from };
    // "9:00 - standup" and "9am: physio" are one thing. "Evening:" says something about all that follows.
    if (/^(?:\s-\s|:)$/.test(m[0]) && isOnlyTimes(low, before, timesIn(low, before))) continue;
    if (m[0] === ":" && HEADER.test(inside(low, trim(low, before)))) {
      found.push(before);
      from = m.to;
      continue;
    }
    cut(m.from, m.to);
  }
  cut(low.length, low.length);
  return found.flatMap((c) => atEveryThen(low, c)).filter((c) => c.to > c.from);
}

function atEveryThen(low: string, span: Span): Span[] {
  const at = [...findAll(low, BEFORE_NEXT, span)].map((m) => m.from).filter((m) => m > span.from);
  return [span.from, ...at].map((from, i) => trim(low, { from, to: at[i] ?? span.to }));
}

/** One piece for each thing, each with its own time. */
export function piecesIn(text: string, clause: readonly Span[]): Piece[] {
  const low = flat(text),
    pieces: Piece[] = [];
  let part: PartOfDay | null = null,
    what: string | null = null;
  for (const span of clause) {
    const said = inside(low, span),
      header = HEADER.exec(said),
      counted = COUNTED.exec(said);
    // "Morning: gym 6.30" is about the morning. "Morning! Kids to school" is only polite.
    if (header && !/^\s*(?::|-|\n|$)/.test(low.slice(span.to))) continue;
    if (header) {
      part = header.groups!.part === "night" ? "evening" : (header.groups!.part as PartOfDay);
      continue;
    }
    // "9 emails, 10 call" is a list by the hour. "3 calls, 9.30 with Acme" is not.
    const isCounted =
      counted &&
      (/^\D/.test(said) ||
        / (?:today|tomorrow|to do|booked|lined up)$/.test(said) ||
        clause.some((one) => one.from > span.from && ONE_OF_THEM.test(inside(low, one))));
    if (isCounted) {
      what = counted.groups!.what!;
      continue;
    }
    const times = timesIn(low, span);
    for (const cut of cuts(low, span, times)) {
      const own = times.filter((t) => t.from >= cut.from && t.to <= cut.to);
      const piece = pieceOf(text, low, cut, own[0] ?? null, part);
      if (what && /^\s*(?:one )?with\b/i.test(piece.words))
        piece.words = `${what} ${piece.words.trim().replace(/^one /i, "")}`;
      add(low, pieces, piece);
    }
  }
  return pieces.filter((p) => p.to > p.from);
}

function pieceOf(text: string, low: string, span: Span, time: Time | null, part: PartOfDay | null): Piece {
  const lengths = [...lengthsIn(low, span)].filter((l) => !time || l.to <= time.from || l.from >= time.to);
  let words = inside(text, span);
  for (const gone of [...(time ? [time] : []), ...lengths, ...findAll(low, UNTIL_LATE, span)].sort(
    (a, b) => b.from - a.from,
  ))
    words = `${words.slice(0, Math.max(0, gone.from - span.from))} ${words.slice(Math.max(0, gone.to - span.from))}`;
  const said = inside(low, span),
    isEnd = time !== null && time.end === null && ENDED.test(words);
  if (isEnd) [words, time] = [words.replace(ENDED, " "), { ...time!, role: "until" }];
  const isShut = time !== null && time.end === null && SHUTS.test(words);
  if (isShut) [words, time] = [words.replace(SHUTS, " "), { ...time!, role: "by" }];
  // "I have until 4 to finish the slides"
  if (
    time?.role === "until" &&
    !time.end &&
    HAS_UNTIL.test(low.slice(span.from, time.from)) &&
    /^\s*to\b/.test(low.slice(time.to))
  )
    time = { ...time, role: "by" };
  return {
    ...span,
    words: words
      .replace(/\((?:it|takes?|lasts?|about|around|for|is|[^\p{L}()])*\)/giu, " ")
      .replace(/^([^(]*)\)/, "$1")
      .replace(IS_NEXT, ""),
    time,
    minutes: lengths[0]?.minutes ?? null,
    part: partIn(said) ?? part,
    under: part,
    isNext: IS_NEXT.test(said),
    ...(isShut ? { shuts: true as const } : {}),
    opens: /[.!?]\s*$/.test(low.slice(0, span.from)) || GOES_BACK.test(said),
  };
}

const partIn = (said: string): PartOfDay | null =>
  /\bmorning\b|\bearly\b/.test(said)
    ? "morning"
    : /\bafternoon\b/.test(said)
      ? "afternoon"
      : /\btonight\b|\bevening\b(?!')|\bat night\b/.test(said) && !/\bparents'? evening\b/.test(said)
        ? "evening"
        : null;

const looksLikeAThing = (said: string) =>
  kindOf(said) !== null || isAction(said.replace(/^(?:i )?(?:need|have|want|got) to /, ""));

/** "Parents evening 5.45 school rang Leo is ill": after the hour somebody new begins, and that is another story. */
export const SOMEBODY_NEW =
  /^\s*(?:the |my |our )?(?!(?:is|has|it|that|which|who|what|and|so|but|then|at|in|on|to|for|with|there)\b)[\p{L}-]+(?:'s (?!\p{L}+(?:\s*$|,))| (?:is|has|rang|just|called|texted|says|said|can't|won't|needs|wants|broke|died|got|bailed|cancell?ed|isn't|hasn't)\b)/u;

export function cuts(low: string, span: Span, times: Time[]): Span[] {
  const at: number[] = [];
  const and = (from: number, to: number) => [...findAll(low, AND, { from, to })].at(-1);
  // "My 5:40 train got cancelled" is one sentence too, about the train that is called by its hour.
  const timeFirst =
    times.length > 0 &&
    (isOnlyTimes(low, { from: span.from, to: times[0]!.to }, [times[0]!]) ||
      /^\s*(?:(?:and|but|so|also|plus) )*(?:my|our|your|the)\s*$/.test(low.slice(span.from, times[0]!.from)));
  for (let i = 0; i + 1 < times.length; i++) {
    const [one, two] = [times[i]!, times[i + 1]!];
    // "I work 10 to 4 from home with a call at 11": the call is the second thing, from home belongs to the first.
    const along = WITH_A.exec(inside(low, { from: one.to, to: two.from }));
    at.push(
      and(one.to, two.from)?.from ?? (timeFirst ? two.from : along ? one.to + along[1]!.length : one.to),
    );
  }
  // "Call mum at 6 and buy milk": the second one has no time, and is still a second thing.
  const first = times[0],
    last = times[times.length - 1];
  const isThing = (from: number, to: number) => looksLikeAThing(inside(low, { from, to }).trim());
  if (last) {
    const more = and(last.to, span.to),
      earlier = and(span.from, first!.from);
    const isThere =
      more &&
      SHUTS_THEN.test(low.slice(span.from, last.from)) &&
      isDoneThere(low.slice(span.from, last.from), low.slice(more.to, span.to));
    if (more && (isThere || isThing(more.to, span.to))) at.push(more.from);
    else if (SOMEBODY_NEW.test(inside(low, { from: last.to, to: span.to })) && !timeFirst) at.push(last.to);
    if (earlier && isThing(span.from, earlier.from) && isThing(earlier.to, first!.from))
      at.unshift(earlier.from);
  }
  return [span.from, ...at].map((from, i) => trim(low, { from, to: at[i] ?? span.to }));
}

/** "Night shift ended at 7", "work finishes 4.30" */
/** "The chemist shuts at 5": whoever has the chemist on their list has to be there by then. */
const SHUTS = /(?<=\p{L}) (?:only |is )?(?:shuts?|closes?|closing|open until|open till)\s*$/iu;
const SHUTS_THEN = /\b(?:shuts?|closes?|closing|is open)\s*$/;
const HAS_UNTIL = /\b(?:have|has|got|given|gave me|only)\s*$/;
const ENDED =
  /(?<=\p{L})(?<!\bbe) (?:(?:that|which) )?(?:ended|ends|ending|finished|finishes|finishing|is over|was over)\s*$/iu;
/** "Flight 14:55, land 18:20" */
const ARRIVES =
  /^(?:and |i |we |it )*(?:lands?|landing|arrives?|arriving|gets? (?:in|there)|due in)(?: (?:in|at) [a-z]+)?$/;
/** "The rehearsal dinner, get there by 5:30" */
const TO_BE_THERE =
  /^(?:(?:and|but|so|i|we|just|really|i'm|i've|i'll|we've) )*(?:(?:need|needs|have|has|got|must|should|want|supposed|meant|gotta)(?: to)? )*(?:be|get|arrive|getting|arriving)(?: (?:there|here))?$/;
const RIDE = /\b(?:flight|plane|train|bus|coach|ferry)\b/i;

/** "Dentist, 11", "lunch at 1, with Sam" and "at work for 1, finish at 9" are one thing each. */
function add(low: string, pieces: Piece[], next: Piece): void {
  const last = pieces[pieces.length - 1],
    said = inside(low, next),
    rest = flat(next.words).trim();
  const join = (more: Partial<Piece>) => {
    pieces[pieces.length - 1] = { ...last!, to: next.to, ...more };
  };
  if (!last) pieces.push(next);
  // The post office shuts at four, and that is by when the parcel has to be there.
  else if (last.shuts && !next.time && isDoneThere(last.words, next.words))
    join({ words: next.words, minutes: next.minutes ?? last.minutes });
  else if (next.shuts && !last.time && isDoneThere(next.words, last.words)) join({ time: next.time });
  else if (!last.time && next.time && isOnlyTimes(low, next, [next.time]))
    join({ time: next.time, part: next.part ?? last.part });
  // Whoever has to be there by then is there when it begins.
  else if (
    !last.time &&
    next.time &&
    !next.time.end &&
    TO_BE_THERE.test(rest) &&
    looksLikeAThing(flat(last.words).trim())
  )
    join({ time: { ...next.time, role: "at" }, part: next.part ?? last.part });
  // "8am, breakfast" is one thing. In "clients at 6, 7 and 8am, breakfast" the 8 is a client.
  else if (
    last.time &&
    !next.time &&
    isOnlyTimes(low, last, [last.time]) &&
    !(
      pieces.length > 1 &&
      /^\s*and\b/.test(last.words) &&
      !/\D/.test(low.slice(pieces.at(-2)!.to, last.from).trim())
    )
  )
    join({ words: next.words, minutes: next.minutes ?? last.minutes });
  // "Party for Ruby, 2 to 4.30 at the village hall"
  else if (
    !last.time &&
    next.time &&
    next.time.from === next.from &&
    GOES_ON.test(rest) &&
    !looksLikeAThing(rest) &&
    !/[.!?\n]/.test(low.slice(last.to, next.from))
  )
    join({
      words: `${last.words} ${next.words.trim()}`,
      time: next.time,
      part: next.part ?? last.part,
      minutes: next.minutes ?? last.minutes,
    });
  // "3 hour induction at 2, finish 5.30": it is the day that ends then.
  else if (last.time && last.minutes && next.time && ENDS.test(rest)) pieces.push(next);
  else if (last.time && !last.time.end && next.time && ENDS.test(rest))
    join({ time: { ...last.time, end: next.time.start } });
  else if (last.time && !last.time.end && next.time && ARRIVES.test(rest) && RIDE.test(last.words))
    join({ time: { ...last.time, end: next.time.start } });
  else if (!next.time && next.minutes && !/[a-z]/.test(rest)) join({ minutes: next.minutes });
  else if (
    !next.time &&
    GOES_ON.test(said) &&
    !looksLikeAThing(said) &&
    !/[.!?\n]/.test(low.slice(last.to, next.from))
  )
    join({ words: `${last.words} ${next.words}` });
  else pieces.push(next);
}
