import { kindOf } from "../kinds.ts";
import { literal } from "../literal.ts";
import { nowIn } from "../now.ts";
import { inThing, isAhead } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Block, Day, Minute, Person, Shock, Thing } from "../types.ts";
import { agree, clock, nameThing, toYou, upper } from "../words.ts";
import { settle } from "./halves.ts";
import type { People } from "./people.ts";
import {
  ANOTHER_DAY,
  CALLED_IN,
  CANT,
  FETCH_NOW,
  HELD,
  HURT,
  ILL,
  IN_REPAIR,
  IS_OVER,
  isStranded,
  LATE,
  MISSED,
  MOVED,
  NO_SERVICE,
  NOT_FREE,
  NOT_READY,
  NOT_STARTED,
  NOT_THERE,
  OFF_SCHOOL,
  ON_THE_WAY,
  OVER,
  OVERSLEPT,
  RIDE,
  RIDE_TROUBLE,
  SCHOOL,
  SOONER_LATER,
  STAY_ON,
  THERE_AT,
  WAITING_FOR,
  SENT_HOME,
  LASTS,
  NEVER_CAME,
  STOPPED,
  WEATHER,
} from "./sounds.ts";
import { lengthsIn, timesIn } from "./times.ts";
import type { Clock, Time } from "./times.ts";
import { whichRides } from "./which-ride.ts";

export type Trouble = {
  shock: Shock;
  /** Said, and not understood. */ missed: number[];
  /** Said, understood, and still a bit of a guess. */ guessed: { clause: number; says: string }[];
};

/** How much bad news does, except keep somebody away. */
const othersIn = ({ add, move, stuck, travel }: Shock) =>
  add.length + move.length + stuck.length + (travel ?? 0);

/** A sentence, and the thing it gives a new time to when we know that already. */
export type News = { said: string; about: string | null };

/** Turn "the 11 got moved to 3" into what it does to a day. In `day.people` are only those who have a part in it. */
export function wrongWith(day: Day, clauses: readonly News[], people: People): Trouble {
  const shock: Shock = { says: "", blocks: [], add: [], move: [], stuck: [], travel: null };
  const missed: number[] = [],
    guessed: Trouble["guessed"] = [],
    heard: string[] = [];
  for (const [i, news] of clauses.entries()) {
    const reader = new Reader(day, shock, people, news, (says) => guessed.push({ clause: i, says }));
    const had = shock.blocks.length,
      others = othersIn(shock);
    let isHeard = reader.read();
    const strangers = shock.blocks.slice(had).filter((b) => !day.people.some((p) => p.key === b.who));
    // Nobody in this day needs Marco, so when he can't come only they know what that changes.
    if (isHeard && strangers.length && othersIn(shock) === others) {
      shock.blocks = shock.blocks.filter((b) => !strangers.includes(b));
      isHeard = shock.blocks.length > had;
    }
    if (isHeard) heard.push(reader.why);
    else missed.push(i);
  }
  shock.says = [...new Set(heard)].join(" ");
  return { shock, missed, guessed };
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

function sentenceOf(said: string): string {
  let rest = toYou(
    said.replace(
      /^\s*(?:(?:and|but|so|now|then|because|sorry|unfortunately|also|actually|oh|ah|well)\s+)+/i,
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

/** Who they mean when it is only a job: the instructor of the driving lesson, the teacher of a class. */
const TEACHES: readonly (readonly [RegExp, RegExp])[] = [
  [/\binstructor\b/, /\b(?:lesson|class)\b/i],
  [/\binstructor\b/, /\bdriving\b/i],
  [/\bteacher\b/, /\b(?:lesson|class|parents)\b/i],
  [/\b(?:trainer|coach)\b/, /\b(?:training|gym|practice|session|match)\b/i],
  [/\b(?:prof|professor|lecturer|tutor)\b/, /\b(?:lecture|class|seminar|tutorial|tutoring|lab)\b/i],
];
/** What stands before "ill" when people leave themselves out: "still feeling a bit". */
const LEFT_OUT_WORDS = new Set(
  (
    "still really so very a an the bit got have has had been being feeling feel feels woke up with think just now this morning today last night all am and but also bad badly terrible awful horrible nasty " +
    "coming down totally completely pretty quite super proper turns out seem to it's actually sorry well not mild raging high possible probably maybe suspected oh no ugh then stomach head some kind of food"
  ).split(" "),
);
/** The hairdresser does your hair, and the photographer takes the photos: the same word goes on differently. */
const IS_JOB = /^[a-z]{3,}(?:er|or|ist|ian|man|nurse|chef|teacher|coach|guy|lady)$/i,
  SAME_START = 4;
/** "The makeup artist is ill": the word before says what they do. */
const DOES_IT =
  /^(?:(?:and|but|so) )?(?:(?:the|my|our) )?([\p{L}-]+) (?:artist|teacher|technician|engineer|instructor|therapist|fitter)\b/u;
/** "My fever is back" and "back has gone" are about you. Whoever else is ill is not. */
const IS_YOURS =
  /^(?:fever|temperature|flu|cold|cough|covid|migraine|headache|head|back|knee|ankle|foot|leg|arm|wrist|hand|finger|toe|shoulder|hip|neck|ribs?|hamstring|throat|voice|stomach|tummy|belly|tooth|eye|ear|chest|body|it|this|that|today|everything|asthma|hangover|period|allergy|allergies)$/;
const SITTER = /\b(?:babysitter|sitter|nanny|childminder|au pair)\b/;
/** What goes for everybody, or for nobody. */
const SERVICES: readonly { said: RegExp; title: RegExp; place: Thing["place"] | null }[] = [
  { said: /\b(?:trains?|rail\w*)\b/, title: /\b(?:trains?|rail)\b/i, place: "station" },
  { said: /\b(?:bus|buses|coach|coaches)\b/, title: /\b(?:bus|coach)\b/i, place: null },
  {
    said: /\b(?:tubes?|metro|underground|subway)\b/,
    title: /\b(?:tube|metro|underground|subway)\b/i,
    place: null,
  },
  { said: /\btrams?\b/, title: /\btram\b/i, place: null },
  { said: /\b(?:ferry|ferries|boats?)\b/, title: /\b(?:ferry|boat)\b/i, place: null },
  { said: /\b(?:flights?|planes?|air|airports?)\b/, title: /\b(?:flight|plane|fly)\b/i, place: "airport" },
];
/** Work that somebody can call you in for, or keep you at. */
export const isJob = (t: Pick<Thing, "title" | "place" | "start" | "end">) =>
  /\b(?:work|shift|office)\b/i.test(t.title) || (t.place === "work" && t.end - t.start >= 4 * 60);
const VISITOR = /\b(?:engineer|plumber|electrician|man|guy|delivery|repair|handyman|builder|van)\b/i;
/** You bring them in the morning, and that is not what changes when school is out early. */
const BRINGS = /\b(?:drop|take|bring)\b/i;
/** "I'm on 2 to 10 instead" */
const ON_DUTY = /\bi(?:'m| am| start| work|'m working| have to start) (?:now )?(?:on|in|at|\d)/;
/** What is late, and you with it. */
const BRINGS_YOU = /^(?:i|we|flight|plane|ferry|boat|taxi|cab|uber|lift|coach|alarm)$/;
const TWO_HOURS = 2 * 60;
const MIDNIGHT = 24 * 60,
  NOON = 12 * 60,
  EVENING = 18 * 60;
/** What a ride takes at least when nobody has said how long it takes on a good day. */
const RIDE_MINUTES = 20;
const IS_SENTENCE = /(?:'s|'re|\b(?:is|are|will|got|has|have|starts?|begins?|moved|changed))\b/;
/** Nothing gets moved to an hour before this one. */
const EARLIEST = 6 * 60;

class Reader {
  /** The sentence as we say it back. */
  why: string;
  readonly #low: string;
  readonly #times: Time[];
  readonly #now: Minute;
  readonly #day: Day;
  readonly #shock: Shock;
  readonly #people: People;
  readonly #said: string;
  readonly #about: Thing | null;
  readonly #guess: (says: string) => void;
  constructor(day: Day, shock: Shock, people: People, { said, about }: News, guess: (says: string) => void) {
    [this.#day, this.#shock, this.#people, this.#said, this.#guess] = [day, shock, people, said, guess];
    this.#about = day.things.find((t) => t.key === about) ?? null;
    this.why = sentenceOf(said);
    this.#low = said.toLowerCase().replace(/[’‘]/g, "'");
    this.#now = nowIn(day);
    this.#times = timesIn(this.#low);
  }

  /** The first way to understand it wins, the most telling one first. */
  read(): boolean {
    const low = this.#low,
      hasTime = this.#times.length > 0;
    if (this.#about && LATE.test(low)) return this.#shift() || this.#notStarted();
    if (this.#about && hasTime) return this.#hasNewTime(this.#about);
    if (IS_OVER.test(low) && !LATE.test(low)) return true;
    if (OVERSLEPT.test(low)) return this.#overslept();
    if (NOT_STARTED.test(low) && this.#notStarted()) return true;
    if (CALLED_IN.test(low) && hasTime && this.#calledIn()) return true;
    if (STAY_ON.test(low) && this.#stayOn()) return true;
    if (SENT_HOME.test(low) && this.#jobs()[0]) return this.#stuck(this.#jobs().at(-1)!);
    if (LASTS.test(low) && this.#lasts()) return true;
    if (NEVER_CAME.test(low)) return this.#neverCame();
    if (THERE_AT.test(low)) return this.#there();
    if (WAITING_FOR.test(low) && this.#waitsFor()) return true;
    if (/\bdriver\b/.test(low) && RIDE_TROUBLE.test(low)) return this.#slower();
    if (HURT.test(low)) return this.#hurt();
    if (ILL.test(low) || (OFF_SCHOOL.test(low) && this.#child())) return this.#ill();
    if (FETCH_NOW.test(low) && !hasTime) return this.#fetch(this.#child());
    if (FETCH_NOW.test(low) && this.#hasNewPickup()) return true;
    if (NOT_READY.test(low) && this.#notReady()) return true;
    if (ON_THE_WAY.test(low) && !hasTime && this.#lateGuest()) return true;
    if (
      (HELD.test(low) && (this.#named() || !/^\s*(?:he|she|they|it)\b/.test(low))) ||
      (NOT_FREE.test(low) && hasTime && this.#named())
    )
      return this.#held();
    if (OVER.test(low) && this.#thing()) return this.#over();
    if (/\b(?:hours?|hrs?|minutes?|mins?|h|m)\b/.test(low) && SOONER_LATER.test(low) && this.#shift())
      return true;
    if (
      (MOVED.test(low) || LATE.test(low) || /\b(?:he|she|it|they)\b/.test(low)) &&
      hasTime &&
      this.#thing(null) &&
      this.#move()
    )
      return true;
    if (MOVED.test(low) && hasTime && this.#move()) return true;
    if (MISSED.test(low)) return this.#missed();
    if (IN_REPAIR.test(low)) return this.#notReady();
    if (NO_SERVICE.test(low)) return this.#noService();
    if (isStranded(low) || (RIDE.test(low) && RIDE_TROUBLE.test(low) && !/\bflight\b/.test(low)))
      return this.#slower();
    if (SITTER.test(low) && (CANT.test(low) || STOPPED.test(low))) return this.#noSitter();
    if ((CANT.test(low) || NOT_THERE.test(low)) && this.#away()) return true;
    if (STOPPED.test(low)) return this.#stop();
    if (WEATHER.test(low)) return this.#slower();
    if (LATE.test(low)) return this.#late();
    return false;
  }

  #block(who: Person, from: Minute, said: Minute, where: string | null): true {
    // "Until 8", said at 8 in the morning, is 8 in the evening.
    const until = said <= from && said + NOON <= MIDNIGHT ? said + NOON : said;
    // "Feeling awful, think I've got flu" is said twice and keeps you at home once.
    if (
      this.#shock.blocks.some(
        (b) => b.who === who.key && b.where === where && b.from <= from && b.until >= until,
      )
    )
      return true;
    const block: Block = {
      key: `${who.key}-away${this.#shock.blocks.length || ""}`,
      who: who.key,
      from,
      until,
      where,
      why: this.why,
    };
    this.#shock.blocks.push(block);
    return true;
  }

  /** Nothing before you are up can happen. */
  #overslept(): boolean {
    const [time] = this.#times;
    if (!time) return this.#late();
    const { minute, sure } = time.start;
    // People wake up in the morning, unless it is 2.
    const up = !sure && minute < 5 * 60 ? minute + NOON : minute;
    this.why = `You overslept until ${clock(up)}.`;
    return this.#block(this.#people.you, Math.min(this.#now, up - 5), Math.max(up, this.#now + 5), null);
  }

  /** Still in the waiting room. */
  #notStarted(): boolean {
    const thing = this.#about ?? this.#thing(null),
      minutes = this.#length() ?? 30;
    if (!thing) return false;
    if (!this.#length())
      this.#guess(`You did not say how late ${nameThing(thing)} ${agree(thing, "is")}. I took half an hour.`);
    const start = Math.max(thing.start, this.#now) + minutes;
    this.#shock.move.push({ thing: thing.key, start, end: start + thing.end - thing.start });
    return true;
  }

  /** The train is cancelled, and the next one gets you there at ten. Until then you are nowhere. */
  #there(): true {
    this.#allOff();
    return this.#block(
      this.#people.you,
      this.#now,
      this.#settled(this.#times.at(-1)!, this.#now, undefined, 5),
      null,
    );
  }

  /** "The call is going to be two hours" */
  #lasts(): boolean {
    const thing = this.#thing(null),
      minutes = this.#length();
    if (!thing || !minutes) return false;
    this.#shock.move.push({ thing: thing.key, start: thing.start, end: thing.start + minutes });
    return true;
  }
  /** The train they had in their day is off. A bus nobody spoke of only makes you late. */
  #neverCame(): boolean {
    const thing = this.#thing(null, { onlyByName: true });
    return thing ? this.#stuck(thing) : this.#late();
  }

  /** Nobody leaves before the plumber has been, and he comes when he comes. */
  #waitsFor(): boolean {
    const thing = this.#thing(null);
    if (!thing) return false;
    if (this.#times.length) this.#move();
    return this.#block(
      this.#people.you,
      this.#now,
      this.#shock.move.find((m) => m.thing === thing.key)?.end ?? thing.end,
      HOME,
    );
  }

  /** Your shift starts when your boss says so. It ends when it did. */
  #calledIn(): boolean {
    const job = this.#jobs()[0],
      to = this.#times.at(-1)!;
    if (!job) return false;
    const start = this.#nearest(to, job);
    this.#shock.move.push({
      thing: job.key,
      start,
      end: job.end > start ? job.end : start + job.end - job.start,
    });
    return true;
  }

  #stayOn(): boolean {
    const jobs = this.#jobs(),
      first = this.#thing(null) ?? jobs[0];
    // A working day with lunch in it is in two parts, and it is the last one that gets longer.
    const job = first && (jobs.filter((t) => t.title === first.title).at(-1) ?? first),
      until = this.#times.at(-1),
      more = this.#length();
    if (!job || (!until && !more)) return false;
    const said = until ? this.#settled(until, job.end) : job.end + more!;
    // "Working till 10", in a shift that ends at two, is ten in the evening.
    const end = said <= job.end && until && !until.start.sure && said + NOON <= MIDNIGHT ? said + NOON : said;
    if (end <= job.end) return false;
    this.#shock.move.push({ thing: job.key, start: job.start, end });
    return true;
  }
  #jobs = () =>
    this.#day.things
      .filter((t) => t.state === "on" && t.doer === "you" && isAhead(this.#day, t) && isJob(t))
      .sort((a, b) => a.start - b.start);

  #hurt(): boolean {
    if (this.#somebody().role === "you") this.#guess("I took it that you stay at home today.");
    return this.#ill();
  }
  #ill(): boolean {
    const taught = this.#taught();
    if (taught) return this.#stuck(taught);
    if (SITTER.test(this.#low)) return this.#noSitter();
    if (!this.#named() && !this.#isYours()) return false;
    const who = this.#patient();
    // You can still take a call from your bed. Nobody asks that of somebody else who is ill.
    if (who.role !== "child") return this.#block(who, this.#now, MIDNIGHT, who.role === "you" ? HOME : null);
    const pickup = this.#pickup(who),
      name = this.#nameIn(who);
    const isTold =
      FETCH_NOW.test(this.#low) ||
      /\b(?:at|from) (?:school|nursery|daycare|kindergarten|preschool)\b/.test(this.#low);
    if (!OFF_SCHOOL.test(this.#low) && (isTold || (pickup && this.#isAtSchool(who)))) {
      if (!isTold) this.#guess(`I took it that ${name} is at school, so somebody has to fetch ${name} now.`);
      return this.#fetch(who);
    }
    if (pickup) this.#guess(`${upper(name)} stays home, so there is no pick-up.`);
    return this.#careFor(who, this.#now);
  }
  /** Somebody who is off school is a child, also when we only hear of them now. */
  #patient(): Person {
    const who = this.#somebody();
    return who.role === "adult" && SCHOOL.test(this.#low) && !kindOf(who.name)
      ? (this.#people.find(who.name, { child: true }) ?? who)
      : who;
  }
  /** Whoever was brought there is there. When nobody said, school has begun at 8:30. */
  #isAtSchool(child: Person): boolean {
    const there = this.#day.things.find(
      (t) =>
        t.place === "school" && t.with.includes(child.key) && /\b(?:drop|take|bring|run)\b/i.test(t.title),
    );
    return there ? there.start <= this.#day.minute : this.#day.minute >= 8 * 60 + 30;
  }
  #nameIn = (person: Person) => person.name.replace(/^The |^Your /, (own) => own.toLowerCase());

  /** School wants the child picked up now, and then somebody has to be at home with it. */
  #fetch(child: Person | null): boolean {
    if (!child) return false;
    if (this.#shock.add.some((t) => t.with.includes(child.key))) return true;
    const { travel } = this.#day,
      minute = this.#now,
      pickup = this.#pickup(child);
    const start = Math.ceil((minute + Math.max(travel, RIDE_MINUTES)) / 15) * 15,
      end = start + 15;
    if (pickup) this.#shock.move.push({ thing: pickup.key, start, end });
    else {
      const name = this.#nameIn(child),
        school = child.name === name ? `${name}'s school` : "School";
      this.#shock.add.push(
        newThing({
          key: `fetch-${child.key}`,
          title: `Pick up ${name}`,
          place: "school",
          where: school,
          start,
          end,
          with: [child.key],
          weight: 2,
          firm: ["time", "place", "today"],
        }),
      );
    }
    return this.#careFor(child, end + travel);
  }
  /** "Emma needs collecting at 4 now" */
  #hasNewPickup(): boolean {
    const child = this.#child(),
      pickup = child && this.#pickup(child);
    if (!pickup) return false;
    const start = this.#nearest(this.#times.at(-1)!, pickup);
    this.#shock.move.push({ thing: pickup.key, start, end: start + pickup.end - pickup.start });
    return true;
  }
  #careFor(child: Person, start: Minute, end = Math.max(EVENING, start + 60)): true {
    if (this.#shock.add.some((t) => t.key === `care-${child.key}`)) return true;
    this.#shock.add.push(
      newThing({
        key: `care-${child.key}`,
        title: `Look after ${this.#nameIn(child)}`,
        place: "home",
        where: HOME,
        start,
        end,
        with: [child.key],
        weight: 2,
        firm: ["time", "place", "today"],
        light: true,
      }),
    );
    return this.#block(child, start, MIDNIGHT, HOME);
  }

  /** Without the babysitter somebody else has to be there while you are out tonight. */
  #noSitter(): true {
    const sitter = SITTER.exec(this.#low)![0],
      out = this.#day.things
        .filter(
          (t) =>
            t.state === "on" &&
            t.doer === "you" &&
            t.start >= 17 * 60 &&
            t.where !== HOME &&
            isAhead(this.#day, t) &&
            !/sitter|nanny/i.test(t.title),
        )
        .sort((a, b) => b.end - b.start - (a.end - a.start))[0];
    this.#block(
      this.#people.find(`the ${sitter}`) ?? this.#people.desk(`The ${sitter}`, "home"),
      this.#now,
      MIDNIGHT,
      null,
    );
    if (!out) return true;
    const child = this.#child() ?? this.#people.find("the kids")!;
    this.#shock.add.push(
      newThing({
        key: `care-${child.key}`,
        title: `Look after ${this.#nameIn(child)}`,
        place: "home",
        where: HOME,
        start: out.start,
        end: out.end,
        with: [child.key],
        weight: 2,
        firm: ["time", "place", "today"],
        light: true,
      }),
    );
    return true;
  }

  #held(): boolean {
    const who = this.#somebody(),
      until = this.#times.at(-1);
    const end = until ? this.#untilTheyCome(who, until) : this.#now + (this.#length() ?? 60);
    if (!until && !this.#length()) this.#guess("You did not say for how long. I took one hour.");
    const where = /\b(?:work|office)\b/.test(this.#low)
      ? who.role === "you"
        ? "Office"
        : `${who.name}'s work`
      : /\bairport\b/.test(this.#low)
        ? "Airport"
        : /\bhome\b/.test(this.#low)
          ? HOME
          : null;
    return this.#block(who, this.#now, end, where);
  }

  /** "Ade can't make it until 10", with drinks at nine, is ten in the evening. */
  #untilTheyCome(who: Person, until: Time): Minute {
    const at = this.#settled(until, this.#now + 60, undefined, 60);
    const next = this.#day.things.find(
      (t) => t.state === "on" && isAhead(this.#day, t) && who.role !== "you" && inThing(t, who.key),
    );
    return next &&
      !until.start.sure &&
      at <= next.start &&
      at + NOON > next.start &&
      at + NOON <= MIDNIGHT &&
      this.#says(who)
      ? at + NOON
      : at;
  }

  #over(): boolean {
    const thing = this.#thing()!,
      until = this.#times.at(-1);
    const end = this.#length()
      ? thing.end + this.#length()!
      : until
        ? this.#settled(until, thing.end)
        : thing.end + 30;
    this.#shock.move.push({ thing: thing.key, start: thing.start, end });
    return true;
  }

  /** "An hour earlier", "delayed by 40 minutes". Without a thing it is you who runs late. */
  #shift(): boolean {
    const minutes = this.#length(),
      isYou = /^\s*(?:(?:and|but|so|now|because) )*(?:i|i'm|i've|we|running)\b/.test(this.#low),
      thing = this.#about ?? this.#thing(undefined, { people: !isYou });
    if (!minutes || !thing) return false;
    const by = /earl|soon|forward/.test(SOONER_LATER.exec(this.#low)!.groups!.way!) ? -minutes : minutes;
    this.#shock.move.push({ thing: thing.key, start: thing.start + by, end: thing.end + by });
    // Until the carer is there, it is you who can't leave.
    if (by > 0 && thing.doer !== "you" && thing.where === HOME && isAhead(this.#day, thing))
      this.#block(this.#people.you, thing.start, thing.start + by, HOME);
    return true;
  }

  #hasNewTime(thing: Thing): boolean {
    this.#move();
    // "Actually gym at 7" is no sentence to put into a letter.
    if (!IS_SENTENCE.test(this.#low))
      this.why = `${upper(nameThing(thing))} ${agree(thing, "is")} at ${clock(this.#shock.move.at(-1)!.start)} now.`;
    return true;
  }

  #move(): boolean {
    const to = this.#times.at(-1)!;
    const isSchool = SCHOOL.test(this.#low) && /\b(?:finish|clos|let|end)/.test(this.#low);
    const thing =
      this.#about ??
      (isSchool
        ? this.#day.things.find(
            (t) =>
              t.place === "school" &&
              !BRINGS.test(t.title) &&
              t.with.some((p) => this.#people.all.some((x) => x.key === p && x.role === "child")),
          )
        : this.#thing(this.#called ?? (this.#times.length > 1 ? this.#times[0]!.start.minute : null), {
            people: true,
          })) ??
      (ON_DUTY.test(this.#low) ? this.#jobs()[0] : undefined);
    if (!thing) return false;
    const start = this.#nearest(to, thing);
    const long = thing.end - thing.start,
      isWindow =
        thing.where === HOME && thing.with.length < 2 && long > TWO_HOURS && VISITOR.test(thing.title);
    // "Between 8 and 12" was when he could come. He does not stay for four hours.
    const end = to.end ? firstAfter(start, to.end) : start + (isWindow ? TWO_HOURS : long);
    this.#shock.move.push({ thing: thing.key, start, end });
    return true;
  }

  /** "The keys won't be ready until 3" is a new time for the keys. "Not until tomorrow" is none at all. */
  #notReady(): boolean {
    const thing =
      this.#thing(null) ??
      (IN_REPAIR.test(this.#low)
        ? this.#day.things.find(
            (t) =>
              t.state === "on" &&
              isAhead(this.#day, t) &&
              /^(?:pick up|collect|get|fetch) .*\b(?:car|van|bike)\b/i.test(t.title),
          )
        : undefined);
    if (IN_REPAIR.test(this.#low)) {
      // Nobody brings anything else there.
      this.why = this.why.replace(/^It(?:'s| is)\b/, "Your car is");
      this.#slower();
    }
    if (thing && ANOTHER_DAY.test(this.#low)) return this.#stuck(thing);
    if (thing && this.#times.length) return this.#move();
    return IN_REPAIR.test(this.#low);
  }

  /** The bus is gone. If it is not in the day, you are only late. */
  #missed(): boolean {
    const what = MISSED.exec(this.#low)!.groups!.what!;
    const thing = this.#day.things.find(
      (t) => t.state === "on" && isAhead(this.#day, t) && t.title.toLowerCase().includes(what),
    );
    if (thing) return this.#stuck(thing);
    return /^(?:bus|train|tram|tube|metro|ferry|alarm)$/.test(what) && this.#late();
  }

  /** Dad can't make lunch: he is not there while it is on. When nothing is said, he is not there all day. */
  #away(): boolean {
    const taught = this.#taught(),
      who = this.#named();
    if (taught) return this.#stuck(taught);
    const isThen = ({ start }: Thing) =>
      this.#times.some((time) => time.start.minute % NOON === start % NOON);
    // "Omar can't do 1" is about what you have with Omar at one.
    const thing =
      this.#thing(null, { onlyByName: true }) ??
      (this.#called === null ? null : this.#thing()) ??
      this.#day.things.find(
        (t) =>
          t.state === "on" &&
          isAhead(this.#day, t) &&
          who !== null &&
          who.role !== "you" &&
          inThing(t, who.key) &&
          isThen(t),
      ) ??
      null;
    if (!who || who.role === "desk") return thing !== null && this.#stuck(thing);
    if (who.role === "you") return thing ? this.#stuck(thing) : false;
    if (thing) return this.#block(who, thing.start, thing.end, null);
    const all = this.#everybodyNamed(who),
      said = this.why;
    for (const one of all) {
      // Each of them hears it about themselves: "Kim bailed".
      if (all.length > 1)
        this.why = said
          .replace(new RegExp(`^${all.map((p) => literal(p.name)).join("(?:,| and) ")}`, "i"), one.name)
          .replace(/ are\b/, " is")
          .replace(/ have\b/, " has");
      this.#block(one, this.#now, MIDNIGHT, null);
    }
    this.why = said;
    return true;
  }
  /** "Kim and Theo bailed" */
  #everybodyNamed = (first: Person) => [
    first,
    ...this.#people.all.filter((p) => p !== first && p.role === "adult" && this.#says(p)),
  ];

  #stop(): boolean {
    const child = this.#child();
    if (SCHOOL.test(this.#low) && child && !/\b(?:play|concert|trip|run|club)\b/.test(this.#low))
      return this.#careFor(child, this.#now);
    const thing = this.#thing() ?? this.#taught();
    if (thing) return this.#stuck(thing);
    const who = this.#named();
    return who !== null && who.role === "adult" && this.#block(who, this.#now, MIDNIGHT, null);
  }
  #stuck(thing: Thing): true {
    if (!this.#shock.stuck.some((s) => s.thing === thing.key))
      this.#shock.stuck.push({ thing: thing.key, why: this.why });
    return true;
  }

  #slower(): boolean {
    const low = this.#low,
      length = this.#length(),
      travel = Math.max(this.#day.travel, RIDE_MINUTES);
    const ride = length
      ? length
      : /\bthree times|triple\b/.test(low)
        ? travel * 3
        : /\btwice|double|traffic|slow|mess|chaos\b/.test(low)
          ? travel * 2
          : Math.max(travel * 2.5, travel + 30);
    this.#shock.travel = Math.max(this.#shock.travel ?? 0, Math.ceil(ride / 5) * 5);
    // A strike does not only slow you down. The train itself is off.
    if (!/\b(?:slow|mess|chaos|delays?|delayed)\b/.test(low)) this.#allOff();
    return true;
  }

  /** "No trains today", "the airport is closed": every one of them is off, and the ways in town take longer. */
  #noService(): boolean {
    return this.#times.length > 0 ||
      /\b(?:flights?|planes?|air|airports?|ferry|ferries|boats?)\b/.test(this.#low)
      ? this.#allOff()
      : this.#slower();
  }
  #allOff(): boolean {
    const off = SERVICES.filter(({ said }) => said.test(this.#low)),
      isBy = (t: Thing) => SERVICES.find(({ title }) => title.test(t.title));
    // "Trip to Leeds" from the station is by train, when nothing else is said.
    const all = this.#day.things.filter(
      (t) =>
        t.state === "on" &&
        isAhead(this.#day, t) &&
        off.some((service) => (isBy(t) ? isBy(t) === service : service.place === t.place)),
    );
    // "No trains after 4" leaves the one in the morning alone.
    const [time] = this.#times,
      from = time && this.#settled(time, this.#now),
      isOff = (t: Thing) =>
        from === undefined ||
        (time!.role === "until" || time!.role === "by" ? t.start < from : t.start >= from);
    for (const t of whichRides(this.#low, all.filter(isOff), from)) this.#stuck(t);
    return all.some(isOff);
  }

  /** Rob is late, not you. What you do with him alone starts when he is there. The others start without him. */
  #lateGuest(): boolean {
    const who = this.#named(),
      minutes = this.#length() ?? 30;
    if (!who || who.role === "you") return false;
    const named = this.#thing(null, { onlyByName: true });
    // "Fi's train is late" is about meeting Fi, and not about your own train.
    const next =
      this.#day.things
        .filter((t) => t.state === "on" && isAhead(this.#day, t) && inThing(t, who.key))
        .sort((a, b) => a.start - b.start)[0] ?? named;
    if (!next) return false;
    if (!this.#length())
      this.#guess(`You did not say how late ${this.#nameIn(who)} is. I took half an hour.`);
    if (next.doer === who.key || next.with.length > 1)
      return this.#block(who, this.#now, next.start + minutes, null);
    this.#shock.move.push({ thing: next.key, start: next.start + minutes, end: next.end + minutes });
    return true;
  }

  #late(): boolean {
    const minutes = this.#length() ?? 30,
      who = this.#somebody();
    // A dentist they never told us about is late: that alone does not keep them from lunch.
    if (
      who.role === "you" &&
      this.#subject &&
      !IS_YOURS.test(this.#subject) &&
      !RIDE.test(this.#subject) &&
      !BRINGS_YOU.test(this.#subject)
    )
      return false;
    // "Flight delayed until 8": no thing we know, and an hour.
    const until = this.#times.find((t) => t.role === "until");
    if (until) return this.#block(who, this.#now, this.#settled(until, this.#now, undefined, 5), null);
    if (!this.#length()) this.#guess("You did not say how late. I took half an hour.");
    // Late for the next thing, also when that is still hours away.
    const next = Math.min(
      ...this.#day.things
        .filter((t) => t.state === "on" && inThing(t, who.key) && t.start >= this.#now)
        .map((t) => t.start),
    );
    // Whoever got up late is up by lunch.
    const isFar = next === Infinity || (OVERSLEPT.test(this.#low) && next > this.#now + 2 * 60);
    return this.#block(
      who,
      this.#now,
      (next > this.#now + minutes && !isFar ? next : this.#now) + minutes,
      null,
    );
  }

  /** "The 11 got moved": a thing by the hour it had. */
  get #called(): Minute | null {
    const said =
      /\b(?:the|my|our) (\d{1,2})(?:[:.](\d\d))?(?! ?(?:min|hour|h\b|people|kids))/.exec(this.#low) ??
      /^\s*(\d{1,2})[:.](\d\d) (?:is|got|has|was)\b/.exec(this.#low);
    return said && Number(said[1]) < 24 ? Number(said[1]) * 60 + Number(said[2] ?? 0) : null;
  }
  #length = (): number | null => [...lengthsIn(this.#low)][0]?.minutes ?? null;
  /** "3" is the 3 that makes sense: not over yet, and in the hours of such a thing. */
  #settled(time: Time, near: Minute, thing?: Thing, least = 0): Minute {
    const [found] = settle(
      [
        {
          time: { ...time, role: "at", end: null },
          kind: thing ? kindOf(thing.title) : null,
          part: null,
          minutes: 30,
        },
      ],
      Math.min(near, this.#now),
    );
    // Nothing starts before eight on its own, but the dentist can move to eight sharp.
    const at = found!.start,
      now = thing ? this.#day.minute : this.#now;
    return at < now + least && at + NOON < MIDNIGHT && !time.start.sure ? at + NOON : at;
  }

  /** "At 11 now", about a shift that was at two: of the two elevens the one that is nearer to it, and still to come. */
  #nearest(time: Time, thing: Thing): Minute {
    const { minute, sure } = time.start,
      far = (at: Minute) => Math.abs(at - thing.start);
    const all =
      sure || minute >= NOON
        ? []
        : [minute, minute + NOON].filter((at) => at > this.#day.minute && at >= EARLIEST);
    return all.sort((a, b) => far(a) - far(b))[0] ?? this.#settled(time, thing.start, thing);
  }

  /** The word the sentence is about: "the hairdresser is ill". */
  get #subject(): string {
    return (NAME_FIRST.exec(this.#said)?.groups!.who ?? "").toLowerCase().replace(/^(?:my|our) /, "");
  }
  /** "Feeling rough", "still got a fever", "my fever is back". But "Lena who covers the till is off sick" is about Lena. */
  #isYours(): boolean {
    if (this.#subject) return IS_YOURS.test(this.#subject);
    const before = this.#low.slice(
      0,
      [ILL, HURT, OFF_SCHOOL]
        .map((sound) => sound.exec(this.#low)?.index ?? Infinity)
        .reduce((a, b) => Math.min(a, b)),
    );
    return (
      /\b(?:i|i'm|i've|i'll|me|my|we|we've|we're|myself)\b/.test(before) ||
      (before.match(/[\p{L}']+/gu) ?? []).every((word) => LEFT_OUT_WORDS.has(word))
    );
  }
  #somebody = (): Person => this.#named() ?? this.#people.you;
  #says = (p: Person) =>
    new RegExp(
      `(?<![a-z])${literal(p.name.toLowerCase().replace(/^(?:the|your) /, ""))}(?:'?s)?(?![a-z])`,
      "u",
    ).test(this.#low);
  /** Whoever the sentence starts with, or is about. */
  #named(): Person | null {
    if (
      /^\s*(?:(?:and|but|so|now|because|just|only)\s+)*(?:i|i'm|i've|we|woke|feeling|running|stuck|been|think|can't|sprained|twisted)\b/.test(
        this.#low,
      )
    )
      return this.#people.you;
    const known = this.#people.all.filter((p) => p.role !== "you" && this.#says(p));
    if (known.length) return known.find((p) => p.role !== "desk") ?? known[0]!;
    const first = NAME_FIRST.exec(this.#said)?.groups!.who;
    if (first && !kindOf(first) && !SCHOOL.test(first.toLowerCase())) {
      const found = this.#people.find(first);
      if (found) return found;
    }
    return /\b(?:he|she|him|her|they|them)\b/.test(this.#low) ? this.#child() : null;
  }
  #child(): Person | null {
    const children = this.#people.all.filter((p) => p.role === "child");
    return children.find((p) => this.#says(p)) ?? children[0] ?? null;
  }
  /** What the instructor or the teacher who is not coming would have taught. */
  #taught(): Thing | null {
    const taught = TEACHES.filter(([who]) => who.test(this.#low)).map(([, what]) => what);
    const ahead = this.#day.things.filter((t) => t.state === "on" && isAhead(this.#day, t)),
      who = this.#subject;
    if (!taught.length) {
      const what = DOES_IT.exec(this.#low)?.[1],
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
      this.#thing(null, { onlyByName: true }) ??
      taught.flatMap((what) => ahead.filter((t) => what.test(t.title)))[0] ??
      null
    );
  }
  #pickup = (child: Person) =>
    this.#day.things.find(
      (t) =>
        t.state === "on" &&
        isAhead(this.#day, t) &&
        t.place === "school" &&
        t.with.includes(child.key) &&
        !BRINGS.test(t.title),
    );

  /** Which thing of the day they mean: by its time ("the 11:30"), by its name, or by its place ("the pool is closed"). */
  #thing(
    at: Minute | null = this.#called ?? this.#times[0]?.start.minute ?? null,
    { onlyByName = false, people = false } = {},
  ): Thing | null {
    const said = new Set(this.#low.match(/[\p{L}\p{N}]+/gu)?.filter((w) => w.length > 2 && !FILLING.has(w))),
      kind = kindOf(this.#low);
    const sameWord = (w: string) =>
      said.has(w) ||
      (w.length > 4 &&
        [...said].some((x) => x.length > 4 && (x.startsWith(w.slice(0, 5)) || w.startsWith(x))));
    let best: Thing | null = null,
      most = 0;
    for (const t of this.#day.things) {
      if (t.state !== "on" || !isAhead(this.#day, t)) continue;
      const shared = (t.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(sameWord);
      const named = this.#day.people.filter((p) => shared.includes(p.name.toLowerCase())).length,
        words = shared.length - named;
      const byTime = at !== null && !onlyByName && (at === t.start || at + NOON === t.start);
      // "Rosa's train" is about fetching Rosa, not about your own train home.
      const byPerson =
        people && this.#people.all.some((p) => p.role !== "you" && t.with.includes(p.key) && this.#says(p));
      const points =
        (byTime ? 10 : 0) +
        words * 3 +
        (kind && kindOf(t.title) === kind ? 2 : 0) +
        (new RegExp(`\\b${t.place}\\b`).test(this.#low) ? 2 : 0) +
        (byPerson ? 4 : byTime || words ? named : 0);
      if (points > most) [best, most] = [t, points];
    }
    return best;
  }
}

/** "12 to 8" is over at eight in the evening. */
const firstAfter = (start: Minute, { minute, sure }: Clock): Minute =>
  [minute, minute + NOON, minute + MIDNIGHT].find((m) => m > start && !(sure && m === minute + NOON))!;

const FILLING = new Set(
  "the and with got has was for just now today been cancelled canceled moved can't from make this that until till not won't ready have they their your said says".split(
    " ",
  ),
);
/** "Jo is stuck at work": a name, when what follows is what people do. */
const NAME_FIRST =
  /^\s*(?:(?:and|but|so|now|because|the)\s+)*(?<who>(?:my |our )?[\p{L}-]+)(?='s | is| has| can't| cannot| won't| isn't| hasn't| didn't| just| bailed| cancel| call| says| said| wants| needs| got| pulled| dropped| backed| broke| threw| feels| woke| will| and )/iu;

const newThing = (
  given: Pick<Thing, "key" | "title" | "place" | "where" | "start" | "end" | "with"> & Partial<Thing>,
): Thing => ({ doer: "you", weight: 1, firm: [], light: false, state: "on", stuck: null, ...given });
