import { findAll, inside } from "./text.ts";
import type { Span } from "./text.ts";

/** A time on a clock as it was said. "3" can be night or afternoon, "15:00" and "3 pm" can not. */
export type Clock = { minute: number; sure: boolean; /** Written with minutes, like 9:15. */ digital: boolean };
export type Time = Span & {
  /** at: it starts then. until: it ends then. by: it is done then. around: about then. after: some time later, so not a time at all. */
  role: "at" | "until" | "by" | "around" | "after";
  start: Clock;
  end: Clock | null;
};

const HOURS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const HOUR_WORD = HOURS.join("|");
const MINUTE_WORDS: Record<string, number> = {
  "oh five": 5, five: 5, ten: 10, fifteen: 15, quarter: 15, "a quarter": 15, twenty: 20, "twenty five": 25, "twenty-five": 25, thirty: 30, half: 30, "thirty five": 35, forty: 40, "forty five": 45, "forty-five": 45, fifty: 50,
};
/** "am" or "pm", or simply the end of the number. "1pm" has no gap in it. */
const HALF_DAY = "(?:\\s?(a\\.?m\\b\\.?|p\\.?m\\b\\.?)|\\b)";
const either = (words: Record<string, number>, but: RegExp) => Object.keys(words).filter((w) => !but.test(w)).sort((a, b) => b.length - a.length).join("|");

// Longest first: "half past two" is not "two", and "14:30" is not "14".
const CLOCK = new RegExp([
  "\\b(?<noon>noon|midday|midnight)\\b",
  // "Ten to four" is 3:50, and "2 to 4" is from two to four.
  `\\b(?:(?<past>${either(MINUTE_WORDS, /oh|thirty|forty|fifty|fifteen/)})(?: minutes?)? (?<side>past|after|to|before)|(?<pastNumber>\\d{1,2})(?: minutes?)? past) (?<pastHour>${HOUR_WORD}|\\d{1,2})${HALF_DAY}`,
  `\\bhalf (?<half>${HOUR_WORD}|\\d{1,2})${HALF_DAY}`,
  `\\b(?<hour>[01]?\\d|2[0-4])[:.h](?<minute>[0-5]\\d)${HALF_DAY}`,
  `\\b(?<compact>[01]\\d[0-5]\\d|2[0-3][0-5]\\d)${HALF_DAY}`,
  `\\b(?<word>${HOUR_WORD})(?:[ -](?<wordMinute>${either(MINUTE_WORDS, /quarter|half/)}))?(?: (?<oclock>o'?clock))?${HALF_DAY}`,
  `\\b(?<bare>[01]?\\d|2[0-4])(?: ?(?<bareOclock>o'?clock))?${HALF_DAY}`,
].join("|"), "g");

const LEAD = /(?:^|[\s(])(?<word>from|between|at|by|until|till|til|to|before|after|around|about|for|@|~|starting|starts|from about|at about|at around)\s*$/;
const NOT_A_TIME = /^(?:\s?(?:mins?|minutes?|hours?|hrs?|h|m|days?|weeks?|years?|yrs?|yo|people|guests|persons?|kids?|children|x|km|miles?|percent|st|nd|rd|th|times|more|of|or|other|separate|different)\b|\s?%|-(?:year|hour|minute|day|month)|:\d|[.]\d)/;
const A_FEW = /^\s(?:\w+\s)?(?:meetings|calls|things|classes|lessons|lectures|errands|appointments|interviews|parties|shifts|reviews|deliveries)\b/;
const JOINED = /^\s*(?:-|to|until|till|til|through)\s*$/;
const THEN_A_TIME = new RegExp(`^\\s*(?:-|to|until|till|til|through)\\s*(?:\\d|(?:${HOUR_WORD}|noon|midnight)\\b)`);

/** Things with a number in them that are not times. */
const NAMES = /\b(?:1:1|1-1|1 ?(?:to|on|2) ?1|one (?:to|on) one|24\/7|9\/11|\d+(?:st|nd|rd|th)|(?:room|gate|terminal|platform|flat|number|line|level|floor|year|grade|chapter|part|phase) \d+)\b(?![:.]\d)/g;

type Found = Span & { clock: Clock; lead: string | null; leadFrom: number; strong: boolean };

/** Every time in a stretch of text, in order. */
export function timesIn(text: string, span: Span = { from: 0, to: text.length }): Time[] {
  const names = [...findAll(text, NAMES, span)];
  const found: Found[] = [];
  for (const m of findAll(text, CLOCK, span)) {
    if (names.some((n) => m.from < n.to && m.to > n.from)) continue;
    const time = toClock(m);
    if (!time) continue;
    const before = text.slice(Math.max(span.from, m.from - 16), m.from), after = text.slice(m.to, Math.min(span.to, m.to + 24));
    const lead = LEAD.exec(before);
    const g = m.groups!;
    const strong = time.sure || !(g.bare || g.word) || Boolean(g.wordMinute || g.oclock || g.bareOclock);
    if (!strong) {
      if (NOT_A_TIME.test(after) || A_FEW.test(after)) continue;
      const opens = /^[\s,;:.\-*•(/]*(?:(?:and|then|so|but|um|uh|tomorrow|today|tonight)\s+)*$/.test(text.slice(span.from, m.from));
      const closes = /^\s*(?:$|[,;.!?)\n/]|(?:and|then|but|with|w\/|in|at|until|till|today|tonight|tomorrow|this)\b)/.test(after);
      const range = THEN_A_TIME.test(after);
      const afterRange = found.length > 0 && JOINED.test(text.slice(found[found.length - 1]!.to, m.from));
      // "One" is mostly not a time: a quiet one, one more thing.
      if (g.word === "one" ? !lead && !afterRange : !lead && !opens && !closes && !range && !afterRange) continue;
    }
    found.push({ from: m.from, to: m.to, clock: time, lead: lead?.groups!.word ?? null, leadFrom: lead ? m.from - before.length + lead.index + lead[0].search(/\S/) : m.from, strong });
  }
  return join(text, found);
}

/** "From 2 to 4" is one time with an end, and so is "9:00 - 9:30". */
function join(text: string, found: Found[]): Time[] {
  const times: Time[] = [];
  for (let i = 0; i < found.length; i++) {
    const one = found[i]!, two = found[i + 1];
    const between = two && text.slice(one.to, two.from);
    if (two && (JOINED.test(between!) || (one.lead === "between" && /^\s*and\s*$/.test(between!)))) {
      times.push({ from: one.leadFrom, to: two.to, role: "at", start: one.clock, end: two.clock });
      i++;
    } else times.push({ from: one.leadFrom, to: one.to, role: roleOf(one.lead), start: one.clock, end: null });
  }
  return times;
}

function roleOf(lead: string | null): Time["role"] {
  if (lead === "until" || lead === "till" || lead === "til" || lead === "to") return "until";
  if (lead === "by" || lead === "before") return "by";
  if (lead === "after") return "after";
  return lead !== null && /about|around|~/.test(lead) ? "around" : "at";
}

const hourOf = (said: string) => (HOURS.includes(said) ? HOURS.indexOf(said) + 1 : Number(said));

function toClock(m: RegExpExecArray): Clock | null {
  const g = m.groups!;
  if (g.noon) return { minute: g.noon === "midnight" ? 24 * 60 : 12 * 60, sure: true, digital: false };
  const half = m.slice(1).find((x) => x !== undefined && /^[ap]\.?m/.test(x))?.[0] as "a" | "p" | undefined;
  if (g.pastHour) {
    const hour = hourOf(g.pastHour), minute = g.past ? MINUTE_WORDS[g.past]! : Number(g.pastNumber);
    const isTo = g.side === "to" || g.side === "before";
    if (hour < 1 || hour > 23 || minute > 59) return null;
    return onClock(hour, isTo ? -minute : minute, half, false);
  }
  if (g.half) return hourOf(g.half) > 12 ? null : onClock(hourOf(g.half), 30, half, false);
  if (g.compact) return onClock(Number(g.compact.slice(0, 2)), Number(g.compact.slice(2)), half, true);
  if (g.word) return onClock(hourOf(g.word), g.wordMinute ? MINUTE_WORDS[g.wordMinute]! : 0, half, false);
  if (g.hour) return { ...onClock(Number(g.hour), Number(g.minute), half, /^0/.test(g.hour)), digital: true };
  return onClock(Number(g.bare), 0, half, /^0/.test(g.bare!));
}

function onClock(hour: number, minute: number, half: "a" | "p" | undefined, sure: boolean): Clock {
  if (half && hour <= 12) return { minute: (hour % 12) * 60 + (half === "p" ? 720 : 0) + minute, sure: true, digital: false };
  return { minute: hour * 60 + minute, sure: sure || hour > 12 || hour === 0, digital: false };
}

const LONG = new RegExp(`\\b(?:for )?(?:about )?(?:(?<number>\\d+(?:\\.\\d)?|half an|an|a|${HOUR_WORD}|a couple of)[ -]?(?<unit>hours?|hrs?|h|minutes?|mins?|min|m)\\b(?<more> and a half)?)`, "g");
/** "For two hours", "45 min", "an hour and a half". */
export function* lengthsIn(text: string, span?: Span): Generator<Span & { minutes: number }> {
  for (const m of findAll(text, LONG, span)) {
    const said = m.groups!.number!;
    const number = said === "half an" ? 0.5 : said === "a couple of" ? 2 : /^an?$/.test(said) ? 1 : hourOf(said);
    const minutes = Math.round((number + (m.groups!.more ? 0.5 : 0)) * (m.groups!.unit!.startsWith("h") ? 60 : 1));
    if (minutes > 0 && minutes <= 24 * 60) yield { from: m.from, to: m.to, minutes };
  }
}

export const isOnlyTimes = (text: string, span: Span, times: Time[]) => {
  let rest = inside(text, span);
  for (const t of times) rest = rest.replace(inside(text, t), "");
  return !/[a-z0-9]/.test(rest.replace(/\b(?:and|then|at|on|the)\b/g, ""));
};
