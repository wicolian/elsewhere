import type { Block, Minute, Person, Thing } from "../types.ts";
import { clock, upper } from "../words.ts";
import { settle } from "./halves.ts";
import type { People } from "./people.ts";
import { soundsWrong } from "./sounds.ts";
import { isTalk } from "./talk.ts";
import { flat, inside } from "./text.ts";
import { timesIn } from "./times.ts";
import type { Clock } from "./times.ts";

// "My husband Tom can help", "Jo is free after 2", "my mum is away". Nothing to do, and nothing that went wrong. It says who
// could take something over, and when.

type Hours = { from: Minute; until: Minute };
/** Somebody, and the hours they have for you. None: they can't help today. Null: nobody said when. */
type Helper = { who: Person; free: Hours[] | null };

/** When people are up to help you, if they don't say morning or evening. */
const HELPING_HOURS = [7 * 60, 22 * 60] as const;
const NOON = 12 * 60,
  EVENING = 18 * 60,
  MIDNIGHT = 24 * 60;

const MAYBE =
  "(?: (?:also|too|maybe|probably|perhaps|always|usually|definitely|easily|still|just|even|only|actually|happily|all))*";
const HELPING =
  "help|do|drive|grab|come|cover|step in|jump in|fill in|stand in|lend|take|pick|drop|collect|fetch|get|bring|watch|look after|mind|babysit|have|be (?:there|here|around|home|free)|go|give|sit|cook|run|stay|swap|support|handle|manage|sort";
const FREE =
  "free|around|about|available|home|at home|off|off work|not (?:working|busy)|on (?:hand|standby)|nearby|close by|here|in|(?:happy|able|willing) to help|there(?: to help)?|retired|back|back home|working from home|wfh";
const GONE =
  "away|out|busy|not (?:free|around|available|here|home|there|in)|unavailable|at work|working|travell?ing|abroad|out of town|on holiday|on a trip|overseas";
const IS = "(?:'s| is| are|'re| will be|'ll be| should be| might be| could be)";
/** What people add, and what changes nothing about it. */
const REST =
  "(?: (?:today|tomorrow|tonight|now|right now|then|too|also|as well|though|anyway|again|maybe|probably|perhaps|if needed|if need be|if necessary|if i need (?:it|him|her|them)|in an emergency|to help|for me|for us|and can help|after all|all|sorry|unfortunately))*";
/** Where they live or work says nothing about when: "Priya next door", "Ed from upstairs". */
const WHERE_THEY_ARE =
  /(?<=\p{L}) (?:(?:from )?(?:next door|upstairs|downstairs|across the (?:road|street|hall)|down the (?:road|street|hall))|from (?:work|school|the office|the gym|church))(?= (?:can|could|is|will|would|might|has|offered|said|says)\b)|(?<=\p{L}) from (?:work|school|the office|the gym|church)$/iu;
const sentences = (...all: string[]) => all.map((said) => new RegExp(`^${said}$`, "iu"));

const CAN_HELP = sentences(
  `(?:can|could|would|will|might) (?<who>.+?) (?:${HELPING})\\b.*`,
  `(?<who>.+?)${MAYBE}(?: can| could| would| will|'ll|'d| might| may|(?: is|'s| are)? (?:able|happy|willing|ready) to| offered to| (?:said|says) (?:he|she|they)(?: can| could| will| would|'ll|'d))${MAYBE}(?: be able to| be happy to)? (?:${HELPING})\\b.*`,
  `(?<who>.+?) (?:can|could)(?: do so)?${REST}`,
  `(?<who>.+?)${IS}${MAYBE} (?:${FREE})${REST}`,
  `(?<who>.+?) (?:has|have) (?:got )?(?:time|the day off|a day off|nothing on|no plans|a car)${REST}`,
  `(?<who>.+?) (?:offered|volunteered|(?:doesn't|isn't) work(?:ing)?|lives? (?:next door|nearby|close by|round the corner|down the road|with (?:me|us)))${REST}`,
  `(?:(?:i|we) )?(?:(?:can|could|might|will|'ll|should) )?(?:always |also )?(?:ask|rely on|count on) (?:maybe )?(?<who>.+?)(?: (?:for help|to (?:${HELPING})\\b.*))?${REST}`,
  `(?:(?:i|we) )?(?:(?:can|could|might|will|'ll) )?(?:always )?(?:get|have) (?<who>.+?) to (?:${HELPING})\\b.*`,
);
const CANT_HELP = sentences(
  `(?<who>.+?) (?:can't|cannot|can not|couldn't|won't|will not|isn't able to)(?: be able to)? (?:help|do|drive|cover|take)\\b(?: (?:it|that|out|over|me|us|with anything))?${REST}`,
);
const IS_GONE = sentences(
  `(?<who>.+?)(?:${IS}${MAYBE} (?:${GONE})| (?:isn't|aren't|won't be) (?:${FREE})| works)${REST}`,
);
/** "She has to go at 5" */
const LEAVES = sentences(
  `(?<who>.+?) (?:has to|have to|needs to|must|will have to|'ll have to|should) (?:go|leave|be off|be gone|head off|get going|get back)${REST}`,
);
/** Fewer words, or words that go with a thing as well: only about somebody we are sure of. */
const IS_WORKING = sentences(`(?<who>.+?) (?:work|working|at work|(?:has|have) to work)${REST}`),
  IS_HOME = sentences(`(?<who>.+?) (?:free|available|home|at home|off work)${REST}`);
/** "Tom can help, but Jo can't" */
const NOT_THEM = sentences(`(?<who>.+?) (?:can't|cannot|can not|couldn't|won't|isn't|aren't)${REST}`);
/** "Omar can't do 1", "Omar can only do 2": about a time you had agreed on, and not about help. */
const AGREED = /\b(?:can't|cannot|can not|couldn't|can only|could only) (?:do|make)$/i;
/** From then on they are there. */
const COMES_HOME = sentences(
  `(?<who>.+?)(?: (?:gets|comes|is|will be|finishes|gets off)|'s)(?: (?:back|home|in|done|work|from work|off work))+${REST}`,
  `(?<who>.+?) finishes${REST}`,
);
/** "Who could help?" "Tom or my sister, maybe." */
const ONLY_A_NAME = sentences(`(?<who>.+?)(?: (?:can|could|would|might))?${REST}`);
const NOBODY = sentences(
  "(?:(?:there(?:'s| is)|i have|i've got|we have) )?(?:nobody|no one|no-one|noone|none|not anyone|no|nope|just me|only me|me|myself|i'm (?:on my own|alone|by myself))(?: (?:can|could|help|else|is|free|around|available|here|there|really|at all|today|sorry|i know|i can ask|to ask|to help|comes to mind|unfortunately|me))*",
);

/** Words before the person. "Or" and "maybe" go on with a list of names. */
const LEAD =
  /^(?:(?:and|but|so|or|also|plus|then|maybe|perhaps|probably|possibly|luckily|well|ok|yes|yeah|i think|i guess|i know|i suppose|either|even|there's always|there is always|there's|there is) )+/i;
/** "She has a car and is around until noon" */
const SAME_ONE = /^(?:(?:and|but|so) )+(?=(?:can|could|will|would|might|has|is|works?)\b)/i;
const GOES_ON = /^(?:or|and|maybe|perhaps|possibly|even|also)\b|\b(?:too|as well|also)$/i;
/** With an hour these are a thing in the day: "Dad can pick up Leo at 3". */
const DOES_IT_AT =
  /\b(?:do (?!it\b|that\b|so\b)|cook|make|give|pick|drop|collect|fetch|get|bring|take|look after|babysit|watch|come|be (?:here|there))\b|\b(?:is|'s) (?:here|in|there)\b/i;
const DOES_IT_FOR = /\b(?:look after|babysit|watch|take|walk)\b/i;

/** Hours that go by a name. */
const PARTS: readonly (readonly [RegExp, Partial<Hours>])[] = [
  [/ (?:(?:in the|during the|this|all) morning|(?:the )?mornings)\b/i, { until: NOON }],
  [/ (?:(?:in the|during the|this|all) afternoon|(?:the )?afternoons)\b/i, { from: NOON, until: EVENING }],
  [/ (?:(?:in the|during the|this|all) evening|(?:the )?evenings)\b| tonight\b/i, { from: EVENING }],
  [/ (?:at lunch(?: ?time)?|over lunch)\b/i, { from: NOON, until: NOON + 120 }],
  [/ after lunch\b/i, { from: NOON + 120 }],
  [/ before lunch\b/i, { until: NOON }],
  [/ after school\b/i, { from: 15.5 * 60 }],
  [/ after work\b/i, { from: EVENING }],
];
const ALL_DAY =
  / (?:all day(?: long)?|the whole day|all the time|the whole time|(?:at )?any ?time(?: (?:of|during) the day| today| at all)?|whenever(?: (?:you|we|i) (?:need|want|like|ask)(?: (?:it|him|her|them|help))?| needed| necessary)?|no matter when|day and night|(?:from )?morning (?:to|till|until) (?:evening|night)|most of the day|until (?:late|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week))\b/gi;
/** More people than one, by the names they have on their own. */
const SEVERAL = new Map<string, readonly string[]>(
  Object.entries({
    parents: ["mum", "dad"],
    grandparents: ["grandma", "grandpa"],
    neighbours: ["my neighbour"],
    neighbors: ["my neighbor"],
    friends: ["my friend"],
    colleagues: ["my colleague"],
    coworkers: ["my colleague"],
    flatmates: ["my flatmate"],
    roommates: ["my roommate"],
    "in-laws": ["my family"],
    family: ["my family"],
    relatives: ["my family"],
    folks: ["my family"],
  }),
);

/** Everybody who could take something over today. */
export class Helpers {
  readonly #all = new Map<string, Helper>();
  readonly #people: People;
  readonly #now: Minute;
  /** The page asked who could help, so a name is enough. */
  readonly #isAnswer: boolean;
  /** Who was spoken of last: "he" is that one. */
  #last: Person[] = [];
  #subject: string | null = null;
  constructor(people: People, now: Minute, isAnswer: boolean) {
    [this.#people, this.#now, this.#isAnswer] = [people, now, isAnswer];
  }

  has = (who: string) => this.#all.has(who);
  forget(all: readonly string[]): void {
    for (const who of all) this.#all.delete(who);
  }
  /** The keys of whoever was spoken of last. */
  get last(): string[] {
    return this.#last.map((p) => p.key);
  }

  /** Null when it says something else. "gone": they are not there, which is bad news for whatever they have a part in. */
  hears(said: string): "help" | "gone" | null {
    const text = said
        .replace(/[’‘]/g, "'")
        .replace(/[^\p{L}\p{N}' :.,/&-]+/gu, " ")
        .replace(/\s+/g, " ")
        .trim(),
      bare = (this.#last.length ? text.replace(SAME_ONE, "they ") : text)
        .replace(LEAD, "")
        .replace(/^next door(?= (?:can|could|is|will|might)\b)/i, "my neighbour")
        .replace(WHERE_THEY_ARE, "");
    if (
      NOBODY.some((all) => all.test(bare)) &&
      (this.#isAnswer || /\b(?:help|free|around|available|on my own|by myself)\b/i.test(bare))
    )
      return "help";
    const { rest, free, isAt, isRange } = this.#when(bare);
    if (isAt && AGREED.test(rest)) return null;
    const leaving = isAt && free ? this.#who(LEAVES, rest, { sure: true }) : null;
    if (leaving) return this.#take(leaving, [{ from: 0, until: free![0]!.from }]);
    const goesOn = this.#last.length > 0 && GOES_ON.test(text);

    // "But not before noon". And "any time", which takes back nothing that was said before.
    if (!rest && this.#last.length) return free ? this.#take(this.#last, free) : "help";
    if (!(isAt && DOES_IT_AT.test(rest)) && !(isRange && DOES_IT_FOR.test(rest))) {
      const who = soundsWrong(flat(rest)) ? null : this.#who(CAN_HELP, rest);
      if (who) return this.#take(who, free);
    }
    const away =
      this.#who(CANT_HELP, rest) ?? this.#who(IS_GONE, rest) ?? this.#who(IS_WORKING, rest, { sure: true });
    if (away) {
      this.#take(away, free ? without(free) : []);
      return CANT_HELP.some((all) => all.test(rest)) ? "help" : "gone";
    }
    const not = this.#last.length ? this.#who(NOT_THEM, rest) : null;
    if (not) return this.#take(not, []);
    const home =
      (free && this.#who(COMES_HOME, rest, { sure: true })) ?? this.#who(IS_HOME, rest, { sure: true });
    if (home) return this.#take(home, free);
    const named =
      (this.#isAnswer || goesOn) && !isAt && !soundsWrong(flat(bare)) && !isTalk(bare)
        ? this.#who(ONLY_A_NAME, rest)
        : null;
    if (named) return this.#take(named, free);
    this.#subject =
      /^(?<who>(?:(?:my|our) )?\p{L}+(?: \p{Lu}\p{L}+)?)(?:'s| is| has| was| gets| will| said| says)\b/u.exec(
        bare,
      )?.groups!.who ?? this.#subject;
    return null;
  }

  /** Later words count, and words without an hour take none back: "Jo is busy until 2, but then she can help". */
  #take(who: readonly Person[], free: Hours[] | null): "help" {
    this.#last = [...who];
    for (const one of who)
      this.#all.set(one.key, {
        who: one,
        free: free ?? (this.#all.get(one.key)?.free?.length ? this.#all.get(one.key)!.free : null),
      });
    return "help";
  }

  /** Everybody the sentence is about, if it is one of these and all of them are people. */
  #who(sentences: readonly RegExp[], said: string, how = { sure: false }): Person[] | null {
    for (const sentence of sentences) {
      const who = sentence.exec(said)?.groups!.who;
      const all = who && this.#named(who, how);
      if (all) return all;
    }
    return null;
  }
  #named(who: string, how: { sure: boolean }): Person[] | null {
    if (/^(?:he|she|they|him|her|them)$/i.test(who)) {
      const before = this.#last.length
        ? this.#last
        : this.#subject
          ? [this.#people.helper(this.#subject)]
          : [];
      return before.length && before.every((p) => p !== null) ? (before as Person[]) : null;
    }
    const names = who
      .split(/\s*(?:,|\/|&|\bor\b|\band\b)\s*/i)
      .map((name) => name.replace(LEAD, "").trim())
      .filter(Boolean);
    if (names.length > 5) return null;
    const all = names
      .flatMap((name) => SEVERAL.get(flat(name).replace(/^(?:both )?(?:of )?(?:my|our|the) /, "")) ?? [name])
      .map((name) => this.#people.helper(name, how));
    return all.length && all.every((p) => p !== null) ? [...new Set(all)] : null;
  }

  /** The hours in it, and the words without them. */
  #when(said: string): { rest: string; free: Hours[] | null; isAt: boolean; isRange: boolean } {
    let rest = ` ${said}`.replace(ALL_DAY, " "),
      from: Minute | null = null,
      until: Minute | null = null,
      isAt = false,
      isRange = false;
    const busy: Hours[] = [];
    for (const [part, hours] of PARTS)
      if (part.test(rest)) {
        rest = rest.replace(part, " ");
        from = hours.from ?? from;
        until = hours.until ?? until;
      }
    const low = flat(rest),
      times = timesIn(low);
    for (const time of times) {
      const word = /^[a-z]+/.exec(inside(low, time))?.[0] ?? "",
        before = low.slice(0, time.from),
        isNot = /\bnot\s*$/.test(before);
      const start = this.#at(time.start),
        end = time.end && later(this.#at(time.end), start);
      if (end !== null) {
        isRange = true;
        if (/\b(?:except|not|apart from)\s*$/.test(before)) busy.push({ from: start, until: end });
        else [from, until] = [start, end];
      } else if (/^(?:until|till|til|before|to)$/.test(word) !== isNot && !(word === "after" && isNot))
        until = from === null ? start : later(start, from);
      else if (word === "after" && isNot) until = start;
      else {
        from = start;
        isAt = !/^(?:after|from|starting|before|until|till|til)$/.test(word);
      }
    }
    for (const time of [...times].reverse())
      rest = `${rest.slice(0, time.from).replace(/(?:[\s,]|\b(?:but|and|only|not|any ?time|except|apart from|from|again|some ?time|once it's)\b)+$/i, "")} ${rest.slice(time.to)}`;
    rest = rest
      .replace(/\s+/g, " ")
      .replace(/^[\s,.:-]+|[\s,.:-]+$/g, "")
      .replace(/^(?:but|only|not|any ?time)$/i, "");
    if (from === null && until === null)
      return { rest, free: busy.length ? without(busy) : null, isAt, isRange };
    const isGap = from !== null && until !== null && until <= from;
    return {
      rest,
      free: isGap
        ? [
            { from: 0, until: until! },
            { from: from!, until: MIDNIGHT },
          ]
        : [{ from: from ?? 0, until: until ?? MIDNIGHT }],
      isAt,
      isRange,
    };
  }
  /** "After 2" is after two in the afternoon, also for somebody who types it at night. */
  #at = (start: Clock): Minute =>
    settle(
      [
        {
          time: { from: 0, to: 0, role: "at", start, end: null },
          kind: null,
          part: null,
          minutes: 30,
          hours: HELPING_HOURS,
        },
      ],
      this.#now,
    )[0]!.start;

  /** The hours they are not free, each with a reason to read. What they are in already, they have time for. */
  blocksWith(things: readonly Thing[], taken: readonly Block[]): Block[] {
    const blocks: Block[] = [];
    for (const { who, free } of this.#all.values()) {
      if (free === null) continue;
      const theirs = things
        .filter((t) => t.state === "on" && (t.doer === who.key || t.with.includes(who.key)))
        .map((t) => ({ from: t.start, until: t.end }));
      for (const { from, until } of without([...free, ...theirs])) {
        const start = Math.max(from, this.#now);
        if (start >= until) continue;
        let key = `${who.key}-busy`;
        for (let n = 2; [...taken, ...blocks].some((b) => b.key === key); n++) key = `${who.key}-busy-${n}`;
        blocks.push({ key, who: who.key, from: start, until, where: null, why: whyNot(who, free) });
      }
    }
    return blocks;
  }
}

const later = (minute: Minute, than: Minute) =>
  minute <= than && minute + NOON <= MIDNIGHT ? minute + NOON : minute;

/** What is left of the day without these hours. */
function without(hours: readonly Hours[]): Hours[] {
  const left: Hours[] = [];
  let from = 0;
  for (const one of [...hours].sort((a, b) => a.from - b.from)) {
    if (one.from > from) left.push({ from, until: one.from });
    from = Math.max(from, one.until);
  }
  return from < MIDNIGHT ? [...left, { from, until: MIDNIGHT }] : left;
}

function whyNot({ name }: Person, free: readonly Hours[]): string {
  const [one, two] = free;
  if (!one) return `${upper(name)} can't help today.`;
  if (two) return `${upper(name)} is busy between ${clock(one.until)} and ${clock(two.from)}.`;
  if (one.until === MIDNIGHT) return `${upper(name)} is not free before ${clock(one.from)}.`;
  return one.from === 0
    ? `${upper(name)} is only free until ${clock(one.until)}.`
    : `${upper(name)} is only free between ${clock(one.from)} and ${clock(one.until)}.`;
}
