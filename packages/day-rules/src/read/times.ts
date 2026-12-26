import { kindOf } from "../kinds.ts";
import { isAction } from "../words.ts";
import { findAll, inside } from "./text.ts";
import type { Span } from "./text.ts";

/** A time on a clock as it was said. "3" can be night or afternoon, "15:00" and "3 pm" can not. */
export type Clock = {
  minute: number;
  sure: boolean;
  /** Written with minutes, like 9:15. */ digital: boolean;
};
export type Time = Span & {
  /** at: it starts then. until: it ends then. by: it is done then. around: about then. after: some time later, so not a time at all. */
  role: "at" | "until" | "by" | "around" | "after";
  start: Clock;
  end: Clock | null;
};

const HOURS = [
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];
const HOUR_WORD = HOURS.join("|");
const MINUTE_WORDS: Record<string, number> = {
  "oh five": 5,
  five: 5,
  ten: 10,
  fifteen: 15,
  quarter: 15,
  "a quarter": 15,
  twenty: 20,
  "twenty five": 25,
  "twenty-five": 25,
  thirty: 30,
  half: 30,
  "thirty five": 35,
  forty: 40,
  "forty five": 45,
  "forty-five": 45,
  fifty: 50,
};
/** "am" or "pm", or simply the end of the number. "1pm" has no gap in it. */
const HALF_DAY = "(?:\\s?(a\\.?m\\b\\.?|p\\.?m\\b\\.?)|\\b)";
const either = (words: Record<string, number>, but: RegExp) =>
  Object.keys(words)
    .filter((w) => !but.test(w))
    .sort((a, b) => b.length - a.length)
    .join("|");

// Longest first: "half past two" is not "two", and "14:30" is not "14".
const CLOCK = new RegExp(
  [
    "\\b(?<noon>noon|midday|midnight)\\b",
    // "Ten to four" is 3:50, and "2 to 4" is from two to four.
    `\\b(?:(?<past>${either(MINUTE_WORDS, /oh|thirty|forty|fifty|fifteen/)})(?: minutes?)? (?<side>past|after|to|before)|(?<pastNumber>\\d{1,2})(?: minutes?)? past) (?<pastHour>${HOUR_WORD}|\\d{1,2})${HALF_DAY}`,
    `\\bhalf (?<half>${HOUR_WORD}|\\d{1,2})${HALF_DAY}`,
    `\\b(?<hour>[01]?\\d|2[0-4])[:.h](?<minute>[0-5]\\d)${HALF_DAY}`,
    `\\b(?<compact>[01]\\d[0-5]\\d|2[0-3][0-5]\\d)${HALF_DAY}`,
    // "830 drop off" is half past eight. "830 words" is not.
    `\\b(?<short>[1-9][0-5][05])${HALF_DAY}`,
    `\\b(?<word>${HOUR_WORD})(?:[ -](?<wordMinute>${either(MINUTE_WORDS, /quarter|half/)}))?(?: (?<oclock>o'?clock))?${HALF_DAY}`,
    `\\b(?<bare>[01]?\\d|2[0-4])(?: ?(?<bareOclock>o'?clock))?${HALF_DAY}`,
  ].join("|"),
  "g",
);

const LEAD =
  /(?:^|[\s(])(?<word>(?:by )?no later than|not later than|not after|(?:(?:at )?the )?latest(?: by| at)?|from|between|at|by|until|till|til|to|before|after|around|about|for|@|~|starting|starts|from about|from around|at about|at around|by about|by around)\s*$/;
/** "3 hours", "3 people", "3 of us": counted, and not on a clock. */
const NOT_A_TIME = new RegExp(
  `^(?:\\s?(?:${[
    "mins?|minutes?|hours?|hrs?|h|m|days?|weeks?|months?|years?|yrs?|yo",
    "people|guests|persons?|kids?|children|adults|friends|others",
    "x|km|miles?|percent|words|pages|pounds|quid|euros|dollars|rupees|kg|ml",
    "st|nd|rd|th|times|more|of|or|other|separate|different",
  ].join("|")})\\b(?!')|\\s?%|-(?:year|hour|minute|day|month)|:\\d|[.]\\d)`,
);
const A_FEW =
  /^\s(?:\w+\s)?(?:meetings|calls|things|classes|lessons|lectures|errands|appointments|interviews|parties|shifts|reviews|deliveries|jobs|clients|stops|loads)\b/;
/** "Buy 6 eggs" */
const COUNTS =
  /\b(?:buy|get|order|bake|make|book|send|pack|bring|sell|write|read|mark|run|print|sign|for|with|the|my|a|of|about|around|room|number) $/;
/** What a time is said before: "at the clinic at 3 with Leo". */
const CLOSES =
  /^\s*(?:$|[,;.!?()\n/]|(?:(?:at )?(?:the )?(?:very )?latest|and|then|but|so|with|w\/|in|at|on|near|before|after|over|until|till|today|tonight|tomorrow|this|because|which|that|instead|now|online|works|suits|(?:is|would be|might be) (?:better|easier|fine|ok|okay|good)|for (?:about |around )?(?:\d+(?:\.\d)?|an?|half an|one|two|three|four|five)(?: and a half)?[ -]?(?:hours?|hrs?|minutes?|mins?))\b)/;
const JOINED = /^\s*(?:-|to|until|till|til|through)\s*$/;
const THEN_A_TIME = new RegExp(
  `^\\s*(?:-|to|until|till|til|through)\\s*(?:\\d|(?:${HOUR_WORD}|noon|midnight)\\b)`,
);

/** Things with a number in them that are not times. "Clean the flat 9" is at nine, and "flat 9" is a door. */
const NAMES =
  /\b(?:(?:\d+|five|six|seven|eight)[ -]a[ -]side|1:1|1-1|1 ?(?:to|on|2) ?1|one (?:to|on) one|24\/7|9\/11|\d+(?:st|nd|rd|th)|(?:room|gate|terminal|platform|(?<!\b(?:the|my|our) )flat|number|line|level|floor|year|yr|grade|chapter|part|phase) \d+)\b(?![:.]\d)/g;

const OPENS = /^[\s,;:.\-*•(/]*(?:(?:and|then|so|but|tomorrow|today|tonight)\s+)*$/;
/** "Vet 10 my car broke down" */
const BEGINS_A_STORY = /^ (?:my|our|the) [a-z]+(?:'s| is| has| won't| can't| broke| died| got| just)/;
const startsAThing = (after: string) => {
  const next = /^\s+([a-z][a-z' -]*)/.exec(after)?.[1]?.split(" ").slice(0, 3).join(" ");
  return next !== undefined && (isAction(next) || kindOf(next) !== null);
};

type Found = Span & { opens: boolean; clock: Clock; lead: string | null; leadFrom: number; strong: boolean };

/** Every time in a stretch of text, in order. */
export function timesIn(text: string, span: Span = { from: 0, to: text.length }): Time[] {
  const names = [...findAll(text, NAMES, span)];
  const found: Found[] = [];
  for (const m of findAll(text, CLOCK, span)) {
    if (names.some((n) => m.from < n.to && m.to > n.from)) continue;
    const time = toClock(m);
    if (!time) continue;
    const before = text.slice(Math.max(span.from, m.from - 20), m.from),
      after = text.slice(m.to, Math.min(span.to, m.to + 24));
    const lead = LEAD.exec(before);
    const g = m.groups!;
    // "For 15 min" is a length, and no quarter of an afternoon.
    if (g.bare && !g.bareOclock && /^\s?(?:mins?|minutes?)\b(?!')/.test(after)) continue;
    const strong =
      (time.sure && !g.short) ||
      !(g.bare || g.word || g.short) ||
      Boolean(g.wordMinute || g.oclock || g.bareOclock);
    if (!strong) {
      if (NOT_A_TIME.test(after) || A_FEW.test(after)) continue;
      const opens = OPENS.test(text.slice(span.from, m.from));
      const closes = CLOSES.test(after);
      const range = THEN_A_TIME.test(after);
      const last = found[found.length - 1],
        gap = last && text.slice(last.to, m.from);
      const afterRange =
        gap !== undefined && (JOINED.test(gap) || (last!.lead === "between" && /^\s*and\s*$/.test(gap)));
      // "10 physio 12 lunch with Bea 4 pick up Zoe": in a list without commas every number opens the next thing.
      const inList = !g.word && found[0]?.opens === true && startsAThing(after);
      const isInRow =
        !g.word &&
        found.length > 1 &&
        / [a-z]+ $/.test(before) &&
        !COUNTS.test(before) &&
        /^ (?![a-z]+s\b)[a-z]/.test(after);
      // "Lunch 1 dentist 3 gym 6": between two things it is the hour of the first.
      const isBetween =
        !g.word &&
        !COUNTS.test(before) &&
        (startsAThing(after) || BEGINS_A_STORY.test(after)) &&
        kindOf(text.slice(last?.to ?? span.from, m.from).trim()) !== null;
      // "One" is mostly not a time: a quiet one, one more thing.
      if (
        g.word === "one"
          ? !lead && !afterRange
          : !lead && !opens && !closes && !range && !afterRange && !inList && !isInRow && !isBetween
      )
        continue;
    }
    const opens = OPENS.test(text.slice(span.from, m.from));
    found.push({
      from: m.from,
      to: m.to,
      opens,
      clock: time,
      lead: lead?.groups!.word ?? null,
      leadFrom: lead ? m.from - before.length + lead.index + lead[0].search(/\S/) : m.from,
      strong,
    });
  }
  return join(text, found);
}

/** "Until 4 at the latest" is by four, however it began. */
const AT_LATEST = /^,?\s*(?:at )?(?:the )?(?:very )?latest\b(?!\s+\p{L}+ (?:is|at)\b)/u;
function join(text: string, found: Found[]): Time[] {
  return inRow(text, found).map((time) => {
    const more = AT_LATEST.exec(text.slice(time.to, time.to + 24));
    return more && !time.end ? { ...time, to: time.to + more[0].length, role: "by" } : time;
  });
}
/** "From 2 to 4" is one time with an end, and so is "9:00 - 9:30". */
function inRow(text: string, found: Found[]): Time[] {
  const times: Time[] = [];
  for (let i = 0; i < found.length; i++) {
    const one = found[i]!,
      two = found[i + 1];
    const between = two && text.slice(one.to, two.from);
    if (two && (JOINED.test(between!) || (one.lead === "between" && /^\s*and\s*$/.test(between!)))) {
      times.push({ from: one.leadFrom, to: two.to, role: "at", start: one.clock, end: two.clock });
      i++;
    } else if (
      two?.lead === "from" &&
      roleOf(one.lead) === "until" &&
      !text.slice(one.to, two.leadFrom).trim()
    ) {
      // "Till 4 from 2"
      times.push({ from: one.leadFrom, to: two.to, role: "at", start: two.clock, end: one.clock });
      i++;
    } else
      times.push({ from: one.leadFrom, to: one.to, role: roleOf(one.lead), start: one.clock, end: null });
  }
  return times;
}

function roleOf(lead: string | null): Time["role"] {
  if (lead === "until" || lead === "till" || lead === "til" || lead === "to") return "until";
  if (lead === "before" || /^by\b|latest|later than|not after/.test(lead ?? "")) return "by";
  if (lead === "after") return "after";
  return lead !== null && /about|around|~/.test(lead) ? "around" : "at";
}

const hourOf = (said: string) => (HOURS.includes(said) ? HOURS.indexOf(said) + 1 : Number(said));

function toClock(m: RegExpExecArray): Clock | null {
  const g = m.groups!;
  if (g.noon) return { minute: g.noon === "midnight" ? 24 * 60 : 12 * 60, sure: true, digital: false };
  const half = m.slice(1).find((x) => x !== undefined && /^[ap]\.?m/.test(x))?.[0] as "a" | "p" | undefined;
  if (g.pastHour) {
    const hour = hourOf(g.pastHour),
      minute = g.past ? MINUTE_WORDS[g.past]! : Number(g.pastNumber);
    const isTo = g.side === "to" || g.side === "before";
    if (hour < 1 || hour > 23 || minute > 59) return null;
    return onClock(hour, isTo ? -minute : minute, half, false);
  }
  if (g.half) return hourOf(g.half) > 12 ? null : onClock(hourOf(g.half), 30, half, false);
  if (g.compact) return onClock(Number(g.compact.slice(0, 2)), Number(g.compact.slice(2)), half, true);
  if (g.short) return onClock(Number(g.short[0]), Number(g.short.slice(1)), half, false);
  if (g.word) return onClock(hourOf(g.word), g.wordMinute ? MINUTE_WORDS[g.wordMinute]! : 0, half, false);
  if (g.hour) return { ...onClock(Number(g.hour), Number(g.minute), half, /^0/.test(g.hour)), digital: true };
  return onClock(Number(g.bare), 0, half, /^0/.test(g.bare!));
}

function onClock(hour: number, minute: number, half: "a" | "p" | undefined, sure: boolean): Clock {
  if (half && hour <= 12)
    return { minute: (hour % 12) * 60 + (half === "p" ? 720 : 0) + minute, sure: true, digital: false };
  return { minute: hour * 60 + minute, sure: sure || hour > 12 || hour === 0, digital: false };
}

/** "It might take", in front of a length, belongs to the length. */
const TAKES =
  "(?:\\(\\s*)?(?:(?:it|that|which|it'll|that'll)\\s+)?(?:(?:might|should|will|could|can|probably|usually)\\s+)*(?:takes?|taking|lasts?|lasting)\\s+";
const LONG = new RegExp(
  `(?:${TAKES}|\\b)(?:for )?(?:about |around |another |an extra )?(?:(?<number>\\d+(?:\\.\\d)?|half an|half|an|a|${HOUR_WORD}|a couple of|extra)[ -]?(?<unit>hours?|hrs?|h|minutes?|mins?|min|m)\\b(?<more> and a half)?)`,
  "g",
);
/** "For two hours", "45 min", "it takes an hour and a half". */
export function* lengthsIn(text: string, span?: Span): Generator<Span & { minutes: number }> {
  for (const m of findAll(text, LONG, span)) {
    const said = m.groups!.number!;
    const number = /^half/.test(said)
      ? 0.5
      : said === "a couple of"
        ? 2
        : /^(?:an?|extra)$/.test(said)
          ? 1
          : hourOf(said);
    const minutes = Math.round(
      (number + (m.groups!.more ? 0.5 : 0)) * (m.groups!.unit!.startsWith("h") ? 60 : 1),
    );
    if (minutes > 0 && minutes <= 24 * 60) yield { from: m.from, to: m.to, minutes };
  }
}

export const isOnlyTimes = (text: string, span: Span, times: Time[]) => {
  let rest = inside(text, span);
  for (const t of times) rest = rest.replace(inside(text, t), "");
  return !/[a-z0-9]/.test(
    rest.replace(
      /\b(?:and|then|at|on|the|that's|it's|that is|which is|sometime|some time|sharp|starts|starting)\b/g,
      "",
    ),
  );
};
