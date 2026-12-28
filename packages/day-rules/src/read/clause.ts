// One sentence of bad news, next to the day it is about: who it means, which thing and which time, and what has come of it
// so far. What the sentence does to the day is in `wrong-people.ts` and `wrong-things.ts`.
import { kindOf } from "../kinds.ts";
import { literal } from "../literal.ts";
import { nowIn } from "../now.ts";
import { isAhead } from "../problems.ts";
import type { Block, Day, Minute, Person, Shock, Thing } from "../types.ts";
import { toYou, upper } from "../words.ts";
import { settle } from "./halves.ts";
import { byItsHour } from "./by-its-hour.ts";
import type { ByHour } from "./by-its-hour.ts";
import type { People } from "./people.ts";
import { SCHOOL } from "./sounds.ts";
import { isSoon } from "./soon.ts";
import { lengthsIn, timesIn } from "./times.ts";
import type { Time } from "./times.ts";

/** A sentence, and the thing it gives a new time to when we know that already. */
export type News = {
  said: string;
  about: string | null;
  /** As they typed it, when the rules put it in words of their own. That is what everybody gets to see. */ own?: string;
  /** What they went on to tell after it. */ then?: readonly string[];
  /** The school called, and this is when they fetch the child. */ fetched?: readonly string[];
};

export const MIDNIGHT = 24 * 60,
  NOON = 12 * 60;
/** Nothing gets moved to an hour before this one. */
const EARLIEST = 6 * 60;
/** What a ride takes at least when nobody has said how long it takes on a good day. */
export const RIDE_MINUTES = 20;

/** Who they mean when it is only a job: the instructor of the driving lesson, the teacher of a class. */
const TEACHES: readonly (readonly [RegExp, RegExp])[] = [
  [/\binstructor\b/, /\b(?:lesson|class)\b/i],
  [/\binstructor\b/, /\bdriving\b/i],
  [/\bteacher\b/, /\b(?:lesson|class|parents)\b/i],
  [/\b(?:trainer|coach)\b/, /\b(?:training|gym|practice|session|match)\b/i],
  [/\b(?:prof|professor|lecturer|tutor)\b/, /\b(?:lecture|class|seminar|tutorial|tutoring|lab)\b/i],
];
/** The hairdresser does your hair, and the photographer takes the photos: the same word goes on differently. */
const IS_JOB = /^[a-z]{3,}(?:er|or|ist|ian|man|nurse|chef|teacher|coach|guy|lady)$/i,
  SAME_START = 4;
/** "The makeup artist is ill": the word before says what they do. */
const DOES_IT =
  /^(?:(?:and|but|so) )?(?:(?:the|my|our) )?([\p{L}-]+) (?:artist|teacher|technician|engineer|instructor|therapist|fitter)\b/u;
/** You bring them in the morning, and that is not what changes when school is out early. */
export const BRINGS = /\b(?:drop|take|bring)\b/i;
/** Work that somebody can call you in for, or keep you at. */
export const isJob = (t: Pick<Thing, "title" | "place" | "start" | "end">) =>
  /\b(?:work|shift|(?<!\b(?:post|passport|visa|tax|registry|council|box|ticket) )office)\b/i.test(t.title) ||
  (t.place === "work" && t.end - t.start >= 4 * 60);
const FILLING = new Set(
  "the and with got has was for just now today been cancelled canceled moved can't from make this that until till not won't ready have they their your said says her him his them she".split(
    " ",
  ),
);
/** "Her flight lands at 2:30 now" is about fetching her from the airport. */
const LANDS_THERE = /\b(?:flight|plane)\b|\b(?:he|she|they)(?:'ll| will| only| now)* lands?\b/;
/** "Jo is stuck at work": a name, when what follows is what people do. */
const NAME_FIRST =
  /^\s*(?:(?:and|but|so|now|because|the)\s+)*(?<who>(?:my |our )?[\p{L}-]+)(?='s | is| has| had| fell| slipped| hurt| took| caught| can't| cannot| won't| isn't| hasn't| didn't| just| bailed| cancel| call| says| said| wants| needs| got| pulled| dropped| backed| broke| threw| feels| woke| will| and )/iu;

export class Clause {
  /** The sentence as we say it back. */
  why: string;
  readonly said: string;
  readonly low: string;
  readonly times: Time[];
  /** The thing it is about, when we know that already. */
  readonly about: Thing | null;
  /** The same, when they call it by its hour: "the 5:40 train". That hour is its name then, and none of the `times`. */
  readonly byHour: ByHour<Thing> | null;
  readonly now: Minute;
  readonly then: readonly string[];
  readonly fetched: readonly string[];
  readonly day: Day;
  readonly people: People;
  /** What has come of the news so far, this sentence and the ones before it. */
  readonly shock: Shock;
  /** Something was understood, and is still a bit of a guess. */
  readonly guess: (says: string) => void;
  constructor(
    day: Day,
    shock: Shock,
    people: People,
    { said, about, own, then = [], fetched = [] }: News,
    guess: (says: string) => void,
  ) {
    [this.day, this.shock, this.people, this.said, this.guess] = [day, shock, people, said, guess];
    this.now = nowIn(day);
    this.then = then;
    this.fetched = fetched;
    this.byHour = byItsHour(
      said,
      day.things.filter((t) => t.state === "on" && isAhead(day, t) && (!about || t.key === about)),
    );
    this.about = this.byHour?.thing ?? day.things.find((t) => t.key === about) ?? null;
    this.why = sentenceOf(own ?? said);
    this.low = this.byHour?.rest ?? said.toLowerCase().replace(/[’‘]/g, "'");
    this.times = timesIn(this.low);
  }

  sounds = (like: RegExp) => like.test(this.low);
  get hasTime() {
    return this.times.length > 0;
  }

  /** Somebody can't from here until then, or only at `where`. */
  block(who: Person, from: Minute, said: Minute, where: string | null, not?: string | null): true {
    // "Until 8", said at 8 in the morning, is 8 in the evening.
    const until = said <= from && said + NOON <= MIDNIGHT ? said + NOON : said;
    // "Feeling awful, think I've got flu" is said twice and keeps you at home once.
    if (
      this.shock.blocks.some(
        (b) => b.who === who.key && b.where === where && b.not === not && b.from <= from && b.until >= until,
      )
    )
      return true;
    const block: Block = {
      key: `${who.key}-away${this.shock.blocks.length || ""}`,
      who: who.key,
      from,
      until,
      where,
      ...(not === undefined ? {} : { not }),
      why: this.why,
    };
    this.shock.blocks.push(block);
    return true;
  }

  /** This thing can't happen as it stands. */
  stuck(thing: Thing): true {
    if (!this.shock.stuck.some((s) => s.thing === thing.key))
      this.shock.stuck.push({ thing: thing.key, why: this.why });
    return true;
  }
  /** This thing has other hours now. */
  reschedule({ key: thing }: Thing, start: Minute, end: Minute): true {
    this.shock.move.push({ thing, start, end });
    return true;
  }

  somebody = (): Person => this.named() ?? this.people.you;

  /** Whoever the sentence starts with, or is about. */
  named(): Person | null {
    if (
      /^\s*(?:(?:and|but|so|now|because|just|only)\s+)*(?:i|i'm|i've|we|woke|feeling|running|stuck|been|think|can't|sprained|twisted)\b/.test(
        this.low,
      )
    )
      return this.people.you;
    const known = this.people.all.filter((p) => p.role !== "you" && this.says(p));
    if (known.length) return known.find((p) => p.role !== "desk") ?? known[0]!;
    const first = NAME_FIRST.exec(this.said)?.groups!.who;
    if (first && !kindOf(first) && !SCHOOL.test(first.toLowerCase())) {
      const found = this.people.find(first);
      if (found) return found;
    }
    return /\b(?:he|she|him|her|they|them)\b/.test(this.low) ? this.child() : null;
  }

  says = (p: Person) =>
    new RegExp(
      `(?<![a-z])${literal(p.name.toLowerCase().replace(/^(?:the|your) /, ""))}(?:'?s)?(?![a-z])`,
      "u",
    ).test(this.low);

  child(): Person | null {
    const children = this.people.all.filter((p) => p.role === "child");
    // "The kids are off school", and nobody spoke of kids before.
    if (!children.length && /\b(?:the|my|our) kids\b/.test(this.low)) return this.people.find("the kids");
    return children.find((p) => this.says(p)) ?? children[0] ?? null;
  }

  /** The word the sentence is about: "the hairdresser is ill". */
  get subject(): string {
    return (NAME_FIRST.exec(this.said)?.groups!.who ?? "").toLowerCase().replace(/^(?:my|our) /, "");
  }

  nameIn = (person: Person) => person.name.replace(/^The |^Your /, (own) => own.toLowerCase());

  /** Which thing of the day they mean: by its time ("the 11:30"), by its name, or by its place ("the pool is closed"). */
  thing(
    at: Minute | null = this.called ?? this.times[0]?.start.minute ?? null,
    { onlyByName = false, people = false } = {},
  ): Thing | null {
    if (this.byHour) return this.byHour.thing;
    const said = new Set(this.low.match(/[\p{L}\p{N}]+/gu)?.filter((w) => w.length > 2 && !FILLING.has(w))),
      kind = kindOf(this.low);
    const sameWord = (w: string) =>
      said.has(w) ||
      (w.length > 4 &&
        [...said].some((x) => x.length > 4 && (x.startsWith(w.slice(0, 5)) || w.startsWith(x))));
    let best: Thing | null = null,
      most = 0;
    for (const t of this.day.things) {
      if (t.state !== "on" || !isAhead(this.day, t)) continue;
      const shared = (t.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(sameWord);
      const named = this.day.people.filter((p) => shared.includes(p.name.toLowerCase())).length,
        words = shared.length - named;
      const byTime = at !== null && !onlyByName && (at === t.start || at + NOON === t.start);
      // "Rosa's train" is about fetching Rosa, not about your own train home.
      const byPerson =
        people && this.people.all.some((p) => p.role !== "you" && t.with.includes(p.key) && this.says(p));
      const points =
        (byTime ? 10 : 0) +
        words * 3 +
        (kind && kindOf(t.title) === kind ? 2 : 0) +
        (new RegExp(`\\b${t.place}\\b`).test(this.low) ? 2 : 0) +
        (t.place === "airport" && LANDS_THERE.test(this.low) ? 2 : 0) +
        (byPerson ? 4 : byTime || words ? named : 0);
      if (points > most) [best, most] = [t, points];
    }
    return best;
  }

  /** What the instructor or the teacher who is not coming would have taught. */
  taught(): Thing | null {
    const taught = TEACHES.filter(([who]) => who.test(this.low)).map(([, what]) => what);
    const ahead = this.day.things.filter((t) => t.state === "on" && isAhead(this.day, t)),
      who = this.subject;
    if (!taught.length) {
      const what = DOES_IT.exec(this.low)?.[1],
        done = ahead.find((t) => what && t.title.toLowerCase().split(/\s+/).includes(what));
      if (done) return done;
    }
    if (!taught.length && IS_JOB.test(who))
      return (
        ahead.find((t) =>
          t.title
            .toLowerCase()
            .split(/\s+/)
            .some(
              (word) => word.length >= SAME_START && word.slice(0, SAME_START) === who.slice(0, SAME_START),
            ),
        ) ?? null
      );
    if (!taught.length) return null;
    return (
      this.thing(null, { onlyByName: true }) ??
      taught.flatMap((what) => ahead.filter((t) => what.test(t.title)))[0] ??
      null
    );
  }

  pickup = (child: Person) =>
    this.day.things.find(
      (t) =>
        t.state === "on" &&
        isAhead(this.day, t) &&
        t.place === "school" &&
        t.with.includes(child.key) &&
        !BRINGS.test(t.title),
    );

  /** "School called, I need to get her at 11", and on other days it is at three: the hour they fetch the child today. */
  fetching(child: Person): Thing | undefined {
    const usual = this.pickup(child),
      [only, more] = this.day.things.filter(
        (t) => this.fetched.includes(t.key) && t.state === "on" && t.with.includes(child.key),
      );
    if (only && !more && (!usual || usual === only)) return only;
    if (!usual || this.then.includes(usual.key)) return undefined;
    return this.day.things.find(
      (t) =>
        this.then.includes(t.key) &&
        t.start < usual.start &&
        t.state === "on" &&
        t.place === "school" &&
        t.with.includes(child.key) &&
        /^(?:go )?(?:get|pick|fetch|collect|grab)\b/i.test(t.title),
    );
  }

  jobs = () =>
    this.day.things
      .filter((t) => t.state === "on" && t.doer === "you" && isAhead(this.day, t) && isJob(t))
      .sort((a, b) => a.start - b.start);

  /** "The 11 got moved": a thing by the hour it had. */
  get called(): Minute | null {
    const said =
      /\b(?:the|my|our) (\d{1,2})(?:[:.](\d\d))?(?! ?(?:min|hour|h\b|people|kids))/.exec(this.low) ??
      /^\s*(\d{1,2})[:.](\d\d) (?:is|got|has|was)\b/.exec(this.low);
    return said && Number(said[1]) < 24 ? Number(said[1]) * 60 + Number(said[2] ?? 0) : null;
  }

  length = (): number | null => (isSoon(this.low) ? null : ([...lengthsIn(this.low)][0]?.minutes ?? null));

  /** "3" is the 3 that makes sense: not over yet, and in the hours of such a thing. */
  settled(time: Time, near: Minute, thing?: Thing, least = 0): Minute {
    const [found] = settle(
      [
        {
          time: { ...time, role: "at", end: null },
          kind: thing ? kindOf(thing.title) : null,
          part: null,
          minutes: 30,
        },
      ],
      Math.min(near, this.now),
    );
    // Nothing starts before eight on its own, but the dentist can move to eight sharp.
    const at = found!.start,
      now = thing ? this.day.minute : this.now;
    return at < now + least && at + NOON < MIDNIGHT && !time.start.sure ? at + NOON : at;
  }

  /** "At 11 now", about a shift that was at two: of the two elevens the one that is nearer to it, and still to come. */
  nearest(time: Time, thing: Thing): Minute {
    const { minute, sure } = time.start,
      far = (at: Minute) => Math.abs(at - thing.start);
    const all =
      sure || minute >= NOON
        ? []
        : [minute, minute + NOON].filter((at) => at > this.day.minute && at >= EARLIEST);
    return all.sort((a, b) => far(a) - far(b))[0] ?? this.settled(time, thing.start, thing);
  }
}

/** People leave themselves out: "overslept", "feeling awful", "migraine". A letter that begins like that sounds like a robot. */
const LEFT_OUT: readonly (readonly [RegExp, string])[] = [
  [
    /^(?=(?:overslept|woke|missed|lost|sprained|twisted|broke (?:my|your)|hurt|forgot|slept|think|feel|threw|pulled|can't|couldn't|have to|got (?:a|the|called|stuck|flu|food|up)|only just|just (?:woke|got))\b)/i,
    "you ",
  ],
  [
    /^(?=(?:running|feeling|stuck|coming down|throwing up|vomiting|not feeling|ill|sick|late|unwell|hungover)\b)/i,
    "you're ",
  ],
  [/^(?=been\b)/i, "you've "],
  [/^(?=(?:migraine|fever)$)/i, "you have a "],
  [/^(?=(?:flu|covid|food poisoning)$)/i, "you have "],
];

/** Their words as a sentence to them. */
export function sentenceOf(said: string): string {
  let rest = toYou(
    said.replace(
      /^\s*(?:(?:and|but|so|now|then|because|sorry|unfortunately|also|plus|actually|oh|ah|well)\s+)+/i,
      "",
    ),
  ).replace(/[\s,.;!]+$/, "");
  for (const [pattern, put] of LEFT_OUT)
    if (pattern.test(rest)) {
      rest = put + rest.charAt(0).toLowerCase() + rest.slice(1);
      break;
    }
  return `${upper(rest)}.`;
}
