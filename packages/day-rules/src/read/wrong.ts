import { kindOf } from "../kinds.ts";
import { literal } from "../literal.ts";
import { nowIn } from "../now.ts";
import { inThing, isAhead } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Block, Day, Minute, Person, Shock, Thing } from "../types.ts";
import { toYou, upper } from "../words.ts";
import { settle } from "./halves.ts";
import type { People } from "./people.ts";
import { lengthsIn, timesIn } from "./times.ts";
import type { Time } from "./times.ts";

const ILL = /\b(?:sick(?! of)|ill|unwell|fever|flu|temperature|migraine|food poisoning|throwing up|threw up|vomiting|covid|stomach bug|tummy bug|chicken ?pox|in hospital|injured|broke (?:my|his|her) (?:arm|leg|foot|ankle|wrist))\b/;
const SCHOOL_WORD = "\\b(?:school|nursery|daycare|kindergarten|preschool|childminder)\\b";
const SCHOOL = new RegExp(SCHOOL_WORD);
/** The school calls and wants something. "I need to pick up Mia from nursery" is only a plan. */
const FETCH_NOW = new RegExp(`${SCHOOL_WORD}.*\\b(?:wants?|needs?|asked|called|rang|phoned|calling|says?|said)\\b|\\b(?:has|have|must|needs?|wants?) .*\\b(?:pick|collect|fetch)\\w* .*\\b(?:now|asap|right away|immediately)\\b`);
const LATE = /\b(?:late|behind|delayed|overslept)\b/;
const MOVED = /\b(?:moved|pushed|pulled|brought|bumped|shifted|changed|switched|rescheduled|postponed|is now|now at|starts?|instead|want|wants|finish\w*|ends?|lets? out|clos(?:es|ing))\b/;
const SOONER_LATER = /\b(?<way>earlier|early|sooner|forward|later|back|late|delayed|behind)\b/;
const OVER = /\b(?:runs?|running|goes|going|went|ran) over\b|\boverr?un\w*\b|\blonger\b/;
const STOPPED = /\b(?:cancell?ed|cancels|called off|closed|shut|fell through|falls through|flooded|not happening|burned down|out of order|sold out|no longer)\b/;
const CANT = /\b(?:can't|cannot|can not|won't|couldn't|isn't|is not|not) (?:make|come|coming|do|get|pick|be|able|look|take|going|here)\b|\b(?:bailed|dropped out|pulled out|backed out|unavailable|cancell?ed on)\b/;
const HELD = /\b(?:stuck|held up|trapped|tied up|stranded)\b/;
/** "Jo is busy until 8", but not "I work until 5" or "working until 5": that is a thing in your day. */
const NOT_FREE = /^(?!\s*(?:and |but |so )?(?:i|i'm|i've|we|busy|work|working|teaching|out|away)\b).*\b(?:busy|asleep|teaching|working|works|at work|(?:has|have) to work|away|out|can't|cannot|won't|not|isn't)\b.*\b(?:until|till|til)\b/;
const RIDE = /\b(?:car|van|motor|engine|bike|motorbike|scooter|buse?s?|trains?|tube|metro|underground|subway|trams?|traffic|roads?|motorway|drive|driving|getting (?:around|anywhere)|everything)\b/;
const RIDE_TROUBLE = /\b(?:won't start|wont start|broke\w*|broken|died|dead|flat|stolen|towed|strike|not running|no|cancell?ed|jam|jammed|awful|terrible|closed|slow|longer|twice|double|takes?|snow\w*|flood\w*|suspended)\b/;
const WEATHER = /\b(?:strike|snow(?:ing|ed)?|storm|blizzard|traffic (?:is|jam))\b/;

/** "The plumber says he comes at 2." */
const SAYS_WHEN = /\b(?:says?|said) (?:that )?(?:he|she|it|they)(?:'s|'ll|'re| will| is| are| can)? (?:only |now )?(?:be |here |there |come|comes|coming|arriv\w*|start\w*)\b.*\d/;

/** Does this sound like something went wrong, and not like one more thing to do? */
export const soundsWrong = (said: string) =>
  ILL.test(said) || NOT_FREE.test(said) || STOPPED.test(said) || CANT.test(said) || HELD.test(said) || SAYS_WHEN.test(said) || FETCH_NOW.test(said) || WEATHER.test(said) || (RIDE.test(said) && /won't start|wont start|broke|died|dead|flat|stolen|towed|strike|twice|not running/.test(said)) ||
  (LATE.test(said) && /\b(?:running|i'm|is|be|was|been|overslept|by)\b/.test(said)) || OVER.test(said) || /\b(?:moved|pushed|pulled|brought forward|bumped|shifted|rescheduled|postponed)\b/.test(said) ||
  /\b(?:hours?|minutes?|mins?) (?:earlier|early|later|sooner)\b|\bis now (?:at )?\d/.test(said) || (SCHOOL.test(said) && /\b(?:finish\w*|clos\w*|lets out|ends) (?:early )?(?:at )?\b/.test(said));

export type Trouble = { shock: Shock; /** Said, and not understood. */ missed: number[]; /** Said, understood, and still a bit of a guess. */ guessed: { clause: number; says: string }[] };

/** Turn "the 11 got moved to 3" into what it does to a day. */
export function wrongWith(day: Day, clauses: readonly string[], people: People): Trouble {
  const shock: Shock = { says: "", blocks: [], add: [], move: [], stuck: [], travel: null };
  const missed: number[] = [], guessed: Trouble["guessed"] = [], heard: string[] = [];
  for (const [i, said] of clauses.entries()) {
    const sentence = `${toYou(said.replace(/^\s*(?:and|but|so|now|then|because)\s+/i, "")).replace(/[\s,.;!]+$/, "")}.`;
    const understood = new Reader(day, shock, people, sentence, said).read((says) => guessed.push({ clause: i, says }));
    if (understood) heard.push(sentence.charAt(0).toUpperCase() + sentence.slice(1));
    else missed.push(i);
  }
  shock.says = heard.join(" ");
  return { shock, missed, guessed };
}

class Reader {
  readonly #low: string;
  readonly #times: Time[];
  readonly #now: Minute;
  readonly day: Day;
  readonly shock: Shock;
  readonly people: People;
  readonly why: string;
  readonly said: string;
  constructor(day: Day, shock: Shock, people: People, why: string, said: string) {
    [this.day, this.shock, this.people, this.why, this.said] = [day, shock, people, why, said];
    this.#low = said.toLowerCase().replace(/[’‘]/g, "'");
    this.#now = nowIn(day);
    this.#times = timesIn(this.#low);
  }

  /** The first way to understand it wins, the most telling one first. */
  read(guess: (says: string) => void): boolean {
    const low = this.#low;
    if (ILL.test(low)) return this.#ill(guess);
    if (FETCH_NOW.test(low) && !this.#times.length) return this.#fetch(this.#child());
    if (HELD.test(low) || (NOT_FREE.test(low) && this.#times.length && this.#named())) return this.#held(guess);
    if (OVER.test(low) && this.#thing()) return this.#over();
    if (/\b(?:hours?|hrs?|minutes?|mins?|h|m)\b/.test(low) && SOONER_LATER.test(low) && this.#shift()) return true;
    if ((MOVED.test(low) || LATE.test(low) || /\b(?:he|she|it|they)\b/.test(low)) && this.#times.length && this.#thing(null) && this.#move()) return true;
    if (MOVED.test(low) && this.#times.length && this.#move()) return true;
    if (RIDE.test(low) && RIDE_TROUBLE.test(low) && !/\bflight\b/.test(low)) return this.#slower();
    if (CANT.test(low) && this.#away()) return true;
    if (STOPPED.test(low)) return this.#stop();
    if (WEATHER.test(low)) return this.#slower();
    if (LATE.test(low)) return this.#late(guess);
    return false;
  }

  #block(who: Person, from: Minute, said: Minute, where: string | null): true {
    // "Until 8", said at 8 in the morning, is 8 in the evening.
    const until = said <= from && said + 720 <= 24 * 60 ? said + 720 : said;
    const block: Block = { key: `${who.key}-away${this.shock.blocks.length || ""}`, who: who.key, from, until, where, why: this.why };
    this.shock.blocks.push(block);
    return true;
  }

  #ill(guess: (says: string) => void): boolean {
    const who = this.#somebody();
    if (who.role !== "child") return this.#block(who, this.#now, 24 * 60, HOME);
    const pickup = this.#pickup(who), name = this.#nameIn(who);
    const isTold = FETCH_NOW.test(this.#low) || /\b(?:at|from) (?:school|nursery|daycare|kindergarten|preschool)\b/.test(this.#low);
    if (isTold || (pickup && this.#isAtSchool(who))) {
      if (!isTold) guess(`I took it that ${name} is at school, so somebody has to fetch ${name} now.`);
      return this.#fetch(who);
    }
    if (pickup) guess(`${upper(name)} stays home, so there is no pick-up.`);
    return this.#careFor(who, this.#now);
  }
  /** Whoever was brought there is there. When nobody said, school has begun at 8:30. */
  #isAtSchool(child: Person): boolean {
    const there = this.day.things.find((t) => t.place === "school" && t.with.includes(child.key) && /\b(?:drop|take|bring|run)\b/i.test(t.title));
    return there ? there.start <= this.day.minute : this.day.minute >= 8 * 60 + 30;
  }
  #nameIn = (person: Person) => person.name.replace(/^The |^Your /, (own) => own.toLowerCase());

  /** School wants the child picked up now, and then somebody has to be at home with it. */
  #fetch(child: Person | null): boolean {
    if (!child) return false;
    if (this.shock.add.some((t) => t.with.includes(child.key))) return true;
    const { travel } = this.day, minute = this.#now, pickup = this.#pickup(child);
    const start = Math.ceil((minute + travel) / 15) * 15, end = start + 15;
    if (pickup) this.shock.move.push({ thing: pickup.key, start, end });
    else {
      const school = `${child.name}'s school`;
      this.shock.add.push(newThing({ key: `fetch-${child.key}`, title: `Pick up ${child.name}`, place: "school", where: school, start, end, with: [child.key], weight: 2, firm: ["time", "place", "today"] }));
    }
    return this.#careFor(child, end + travel);
  }
  #careFor(child: Person, start: Minute): true {
    if (this.shock.add.some((t) => t.key === `care-${child.key}`)) return true;
    this.shock.add.push(newThing({
      key: `care-${child.key}`, title: `Look after ${this.#nameIn(child)}`, place: "home", where: HOME, start, end: Math.max(18 * 60, start + 60), with: [child.key], weight: 2, firm: ["time", "place", "today"], light: true,
    }));
    return this.#block(child, start, 24 * 60, HOME);
  }

  #held(guess: (says: string) => void): boolean {
    const who = this.#somebody(), until = this.#times.at(-1);
    const end = until ? this.#settled(until, this.#now + 60, undefined, 60) : this.#now + (this.#length() ?? 60);
    if (!until && !this.#length()) guess("You did not say for how long. I took one hour.");
    const where = /\b(?:work|office)\b/.test(this.#low) ? (who.role === "you" ? "Office" : `${who.name}'s work`) : /\bairport\b/.test(this.#low) ? "Airport" : /\bhome\b/.test(this.#low) ? HOME : null;
    return this.#block(who, this.#now, end, where);
  }

  #over(): boolean {
    const thing = this.#thing()!, until = this.#times.at(-1);
    const end = this.#length() ? thing.end + this.#length()! : until ? this.#settled(until, thing.end) : thing.end + 30;
    this.shock.move.push({ thing: thing.key, start: thing.start, end });
    return true;
  }

  /** "An hour earlier", "delayed by 40 minutes". Without a thing it is you who runs late. */
  #shift(): boolean {
    const minutes = this.#length(), thing = this.#thing();
    if (!minutes || !thing) return false;
    const by = /earl|soon|forward/.test(SOONER_LATER.exec(this.#low)!.groups!.way!) ? -minutes : minutes;
    this.shock.move.push({ thing: thing.key, start: thing.start + by, end: thing.end + by });
    return true;
  }

  #move(): boolean {
    const to = this.#times.at(-1)!;
    const isSchool = SCHOOL.test(this.#low) && /\b(?:finish|clos|let|end)/.test(this.#low);
    const thing = isSchool ? this.day.things.find((t) => t.place === "school" && t.with.some((p) => this.people.all.some((x) => x.key === p && x.role === "child"))) : this.#thing(this.#called ?? (this.#times.length > 1 ? this.#times[0]!.start.minute : null));
    if (!thing) return false;
    const start = this.#settled(to, thing.start, thing);
    const end = to.end ? Math.max(start + 10, this.#settled({ ...to, start: to.end }, start)) : start + thing.end - thing.start;
    this.shock.move.push({ thing: thing.key, start, end });
    return true;
  }

  /** Dad can't make lunch: he is not there while it is on. When nothing is said, he is not there all day. */
  #away(): boolean {
    const who = this.#named();
    if (!who || who.role === "desk") return false;
    const thing = this.#thing(null, true);
    if (who.role === "you") return thing ? this.#stuck(thing) : false;
    return thing ? this.#block(who, thing.start, thing.end, null) : this.#block(who, this.#now, 24 * 60, null);
  }

  #stop(): boolean {
    const thing = this.#thing();
    if (thing) return this.#stuck(thing);
    const who = this.#named();
    return who !== null && who.role === "adult" && this.#block(who, this.#now, 24 * 60, null);
  }
  #stuck(thing: Thing): true {
    this.shock.stuck.push({ thing: thing.key, why: this.why });
    return true;
  }

  #slower(): boolean {
    const { travel } = this.day, low = this.#low, length = this.#length();
    const ride = length ? length : /\bthree times|triple\b/.test(low) ? travel * 3 : /\btwice|double|traffic|slow\b/.test(low) ? travel * 2 : Math.max(travel * 2.5, travel + 30);
    this.shock.travel = Math.max(this.shock.travel ?? 0, Math.ceil(ride / 5) * 5);
    // A strike does not only slow you down. The train itself is off.
    if (/\btrains?\b/.test(low)) for (const t of this.day.things) if (t.place === "station" && isAhead(this.day, t)) this.#stuck(t);
    return true;
  }

  #late(guess: (says: string) => void): boolean {
    const minutes = this.#length() ?? 30, who = this.#somebody();
    if (!this.#length()) guess("You did not say how late. I took half an hour.");
    // Late for the next thing, also when that is still hours away.
    const next = Math.min(...this.day.things.filter((t) => t.state === "on" && inThing(t, who.key) && t.start >= this.#now).map((t) => t.start));
    return this.#block(who, this.#now, (next > this.#now + minutes && next < Infinity ? next : this.#now) + minutes, null);
  }

  /** "The 11 got moved": a thing by the hour it had. */
  get #called(): Minute | null {
    const said = /\b(?:the|my|our) (\d{1,2})(?:[:.](\d\d))?(?! ?(?:min|hour|h\b|people|kids))/.exec(this.#low);
    return said && Number(said[1]) < 24 ? Number(said[1]) * 60 + Number(said[2] ?? 0) : null;
  }
  #length = (): number | null => [...lengthsIn(this.#low)][0]?.minutes ?? null;
  /** "3" is the 3 that makes sense: not over yet, and in the hours of such a thing. */
  #settled(time: Time, near: Minute, thing?: Thing, least = 0): Minute {
    const [found] = settle([{ time: { ...time, role: "at", end: null }, kind: thing ? kindOf(thing.title) : null, part: null, minutes: 30 }], Math.min(near, this.#now));
    const at = found!.start;
    return at < this.#now + least && at + 720 < 24 * 60 && !time.start.sure ? at + 720 : at;
  }

  #somebody = (): Person => this.#named() ?? this.people.all.find((p) => p.role === "you")!;
  /** Whoever the sentence starts with, or is about. */
  #named(): Person | null {
    if (/^\s*(?:(?:and|but|so|now|because|just)\s+)*(?:i|i'm|i've|we|woke|feeling|running)\b/.test(this.#low)) return this.people.all.find((p) => p.role === "you")!;
    const known = this.people.all.filter((p) => p.role !== "you" && new RegExp(`(?<![a-z])${literal(p.name.toLowerCase().replace(/^(?:the|your) /, ""))}(?![a-z])`, "u").test(this.#low));
    if (known.length) return known.find((p) => p.role !== "desk") ?? known[0]!;
    const first = /^\s*(?:(?:and|but|so|now|because|the)\s+)*((?:my |our )?[\p{L}'-]+)/iu.exec(this.said)?.[1];
    if (first && !kindOf(first) && !SCHOOL.test(first.toLowerCase())) { const found = this.people.find(first); if (found) return found; }
    return /\b(?:he|she|him|her|they|them)\b/.test(this.#low) ? this.#child() : null;
  }
  #child(): Person | null {
    const children = this.people.all.filter((p) => p.role === "child");
    return children.find((p) => this.#low.includes(p.name.toLowerCase())) ?? children[0] ?? null;
  }
  #pickup = (child: Person) => this.day.things.find((t) => t.state === "on" && isAhead(this.day, t) && t.place === "school" && t.with.includes(child.key) && !/\b(?:drop|take|bring)\b/i.test(t.title));

  /** Which thing of the day they mean: by its time ("the 11:30"), by its name, or by its place ("the pool is closed"). */
  #thing(at: Minute | null = this.#called ?? this.#times[0]?.start.minute ?? null, onlyByName = false): Thing | null {
    const words = new Set(this.#low.match(/[\p{L}\p{N}]+/gu)?.filter((w) => w.length > 2 && !/^(?:the|and|with|got|has|was|for|just|now|today|been|cancelled|canceled|moved|can't|from|make)$/.test(w)));
    const kind = kindOf(this.#low);
    let best: Thing | null = null, most = 0;
    for (const t of this.day.things) {
      if (t.state !== "on" || !isAhead(this.day, t)) continue;
      const title = (t.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => words.has(w) || (w.length > 4 && [...words].some((x) => x.length > 4 && (x.startsWith(w.slice(0, 5)) || w.startsWith(x)))));
      const people = this.people.all.filter((p) => title.includes(p.name.toLowerCase())).length;
      const byTime = at !== null && !onlyByName && (at === t.start || at + 720 === t.start) ? 10 : 0;
      const points = byTime + (title.length - people) * 3 + (kind && kindOf(t.title) === kind ? 2 : 0) + (new RegExp(`\\b${t.place}\\b`).test(this.#low) ? 2 : 0) + (byTime || title.length > people ? people : 0);
      if (points > most) [best, most] = [t, points];
    }
    return best;
  }
}

const newThing = (given: Pick<Thing, "key" | "title" | "place" | "where" | "start" | "end" | "with"> & Partial<Thing>): Thing => ({ doer: "you", weight: 1, firm: [], light: false, state: "on", stuck: null, ...given });
