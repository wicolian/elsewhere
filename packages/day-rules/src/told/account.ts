import { isForAnimal } from "../animals.ts";
import { isDoneBy } from "../due.ts";
import { isFixed } from "../fixed.ts";
import { isRide } from "../journey.ts";
import { kindOf } from "../kinds.ts";
import { literal } from "../literal.ts";
import { nowIn } from "../now.ts";
import { ONLINE, problems } from "../problems.ts";
import { fetchedAt, fetching, IS_DONE, isFetched, isLeft, soonestFree } from "../read/collect.ts";
import { deadlineIn, waitsFor } from "../read/deadline.ts";
import { fitted, fromHome } from "../read/fit.ts";
import type { Row } from "../read/fit.ts";
import { People } from "../read/people.ts";
import { keyOf, standsOut } from "../read/read.ts";
import { remarked, remarksIn } from "../read/remarks.ts";
import type { Remark } from "../read/remarks.ts";
import { deskOf, firmOf, kindSaid, placeOf, WHERE } from "../read/things.ts";
import { applyShock } from "../shock.ts";
import { FIRM, HOME } from "../types.ts";
import type { Block, Day, Firm, Minute, Person, Shock, Thing, Wanted } from "../types.ts";
import { MIDNIGHT } from "../wishes/join.ts";
import { agree, clock, inside, list, nameThing, upper, isLift } from "../words.ts";
import { aloneUntil, comesBy, isNamedIn } from "./hurried.ts";
import { firmly, nobodyMoves } from "./nobody-moves.ts";
import { NOT_OVER } from "./amiss.ts";
import { isDropped, isFetchedAgain } from "./tidied.ts";
import { ANSWERS, minuteIn, QUESTIONS, written } from "./told.ts";
import { Words } from "./words.ts";
import type { Question, Told, ToldNews, ToldPerson, ToldThing, ToldWish } from "./told.ts";

/** What an answer comes to, in the shape in which everything joins a day. */
export type Account = {
  people: Person[];
  things: Thing[];
  busy: { who: string; blocks: Block[] }[];
  travel: Minute | null;
  shock: Shock | null;
  /** What they ask of every plan. Not there when they ask for nothing. */
  wishes?: Wanted[];
  questions: Question[];
};

/** What must not happen to a thing that stays. Something that is off has not stayed at one either. */
const HELD: Record<NonNullable<ToldWish["hold"]>, readonly Firm[]> = {
  all: FIRM,
  today: ["today"],
  time: ["time", "today"],
  who: ["who", "today"],
  place: ["place", "today"],
};
const NOT_BEFORE =
  /(?:\bnot|n['’]?t)\b[^.,]*\bbefore\b|(?:\bnot|n['’]?t)\b[^.,]*\b(?:here|there|arriv\w+|come|open|start)\b[^.,]*\b(?:till|until)\b/i;
const CLOSES_AT = /\b(?:clos\w+|shut\w*|finish\w*|end\w*)\b[^.,]*\b(?:at|from)\b/i;
const WAS = /\b(?:over)?slept\b|\b(?:was|were|had|woke|got up)\b/i;
const OVERSLEPT = /\b(?:overslept|slept in|still asleep|not up yet)\b/i;
const DEADLINE = /\b(?:deadline|due|hand(?:ed)? in|submit\w*)\b/i;
const BRINGS = /^(?:take|drive|bring|drop)\b.* to\b/i;
const BRING = /\b(?:to (?:the )?(?:school|nursery|daycare|kindergarten)|drop|take|school run)\b/i;
const FETCH = /\b(?:pick.?up|pick|collect|fetch|get|bring)\b/i;
const isAtTheVet = (day: Day, { key }: Person) =>
  day.things.some((t) => t.with.includes(key) && /\b(?:vet|groomer|kennels?|cattery)\b/i.test(t.title));
const SCHOOL = /\b(?:school|nursery|kindergarten|daycare|day care|creche|preschool|childminder)\b/i;
const COMES = /\b(?:com(?:e|es|ing)|arriv(?:e|es|ing)|let (?:him|her|them|\w+ \w+) in)\b/i;
const DRIVE = /\b(?:drive|take|bring|drop|give (?:him|her|them|\w+) a (?:lift|ride))\b/i;
/** "I'm the only one who can drive her" is no lost car. It says that nobody can do it for you. */
const CAN_DRIVE = /\bcan (?:drive|take|bring|give)\b/i,
  NOT = /\b(?:not|no(?![ -]one)|never|without)\b|n['’]?t\b/i,
  ONLY_ME =
    /\b(?:only (?:one|person) (?:who|that)|(?:nobody|no one|no-one) else|(?:has|have|needs?) to be (?:me\b|the one\b)|only (?:i|me)\b)/i;
const IS_AT_IT =
  /\b(?:i['’]?m|i am|we['’]?re|we are)\b(?: \S+){0,2} (?:on (?:shift|duty|call)|at work|working|in work)\b|^(?:on shift|on duty|at work)\b|^shift (?:at|in) .* (?:til|till|until)\b/i;
const AT_IT_UNTIL =
  /\b(?:i['’]?m|i am|we['’]?re|we are) (?:\S+ ){0,2}?(?:on (?:shift|duty|call)|at work|working|in work)\b[^.,;\n]*? (?:til|till|until) (?<till>\S+(?: ?[ap]m)?)/gi;
const HAS_TO_BE_ME = /\b(?:has|have|needs?|got|gotta) (?:to )?be (?:me\b|the one\b)/i;
const CAR = /\b(?:car|van|bike|motorbike)\b/i;
const SITTER = /^(?:the |our |my )?(?:baby.?sitter|sitter|nanny|au pair|child.?minder|carer)$/i;
const BE_THERE = /\b(?:has|have|needs?|must|got)(?: to)? be (?:at|in|on|there)\b/i;
const FOR_WORK = /\b(?:van|truck|lorry|trailer)\b/i;
const A_LOAD = /^(?:deliver|move|haul|transport|load|unload|install|fit)\b/i;
const STILL_ENDS = /\b(?:still (?:end|finish|over|done|until|till)|same end|longer|extra)/i;
/** They have told us that it can't, in so many words. */
const MISSED_IT =
  /\b(?:bus|tram|train|metro|tube|subway)\b.*\b(?:drove (?:past|off|away)|just left|left without)\b|\bmiss(?:ed)? (?:my|the|our) (?:bus|tram|train|metro|tube|subway)\b/i;
const DARK = /\b(?:power|electricity|internet|wi-?fi|broadband)\b/i;
const ONLY_A_DAY =
  /^(?:today|tonight|tomorrow|(?:this |tomorrow )?(?:morning|afternoon|evening|night)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/i;
const CANT_MOVE =
  /\b(?:can(?:no|['’])?t|cannot|not|neither|nor) (?:be )?(?:mov|miss|chang|reschedul)|\bneither\b/i;
const isTheJob = ({ name }: Person) => /^(?:the |your )?(?:work|job|office|boss|manager)$/i.test(name);
const NO_MONEY =
  /\b(?:no (?:money|cash|budget)|can['’]?t afford|too (?:expensive|dear))\b.*\b(?:taxis?|cabs?|ubers?)\b/i;
/** Dad turns seventy once. The dinner can start later, and it can't be next week. */
const BIG_BIRTHDAY =
  /^(?!(?:buy|order|bake|ice|wrap|pick up|collect|get|make|send|post|call|ring|book)\b).*\b(?:birthday|anniversary|\d0th|\d[1-9]?(?:st|nd|rd|th) birthday)\b(?! (?:cake|present|gift|card|flowers|call))/i;
const NIGHTS = /\b(?:over)?night(?:s|shift)?\b/i;
/** "Lunch 12–4" is "lunch 12 to 4". */
const plainly = (says: string) => says.replace(/(?<=\d) ?[–—-] ?(?=\d)/g, " to ").replace(/ ?[–—] ?/g, ", ");
/** "In bed 20:30" and "be in bed by 10" are the same thing. */
const titleOf = (given: string) => {
  const title = upper(given.trim().replace(/^(?:be at |at (?:the )?)(?=\S)/i, ""));
  // "Pick up my daughter" is read back to them.
  return /^(?:(?:be |get )?in(?:to)? bed|bed ?time|bed)$/i.test(title)
    ? "Go to bed"
    : title
        .replace(/(?<=^|\s)(my)(?=\s\p{L})/giu, (my) => (my.startsWith("M") ? "Your" : "your"))
        .replace(THEIR_OWN, (_, before: string, who: string) => `${before}your ${who.toLowerCase()}`)
        .replace(
          /^(?=(?:daughter|son|wife|husband|partner|boyfriend|girlfriend|boy|girl|kid)['’]s\b)./i,
          (d) => `Your ${d.toLowerCase()}`,
        );
};
/** "It is a 25 min drive" is how far it always is. */
const HOW_FAR =
    /\b\d+ ?(?:min(?:ute)?s?|hours?|hrs?)(?:['’]s?)? (?:drive|walk|ride|away|by (?:car|bus|train|bike))\b/i,
  LONGER = /\b(?:now|today|longer|instead|traffic|jam|snow|ice|strike|closed|slow\w*)\b/i;
/**
 * "They moved the exam to eleven and I'm on shift then": the exam is on the day, and the shift too. That you can't from eleven
 * says it once more, and would leave no time for the exam.
 */
const isTheThingItself = (all: readonly Thing[], { from, until }: { from: Minute; until: Minute }) => {
  const yours = all.filter(({ doer, state }) => doer === "you" && state === "on"),
    one = yours.find(({ start, end }) => start === from && end === until);
  return !!one && yours.some((it) => it !== one && it.start < until && it.end > from);
};
const OPENS_UP =
  /^open (?:up )?(?:the|your|my|our) (?:[\p{L}]+ )?(?:shop|store|stall|cafe|café|salon|studio|workshop|garage|office|bakery)$/iu;
/** Somebody else who never drives. "I can't drive" is another matter, and so is "my husband has the car". */
const THEY_DO_NOT_DRIVE =
  /^(?!.*\b(?:i|i['’]?m|we|my car|the car|our car|van)\b).*\b(?:(?:does ?n['’]?t|does not)|\b(?:she|he|they|mum|mom|dad|gran\w*|nan) (?:can ?n?['’]?t|cannot)) drive\b/i;
/** The car can't. You can, on foot. */
const CAR_IS_AWAY =
  /\b(?:my|the|our) (?:car|van|truck)(?:['’]s| is| will be)? (?:still )?(?:at|in|with) the (?:shop|garage|mechanic\w*|dealer\w*)\b/i;
/** "At the garage till noon" */
function tillIn(said: string): Minute | null {
  const [, hour, minute, half] =
    /\b(?:un)?till? (noon|midday|\d{1,2})(?:[:.](\d\d))? ?(am|pm)?\b/i.exec(said) ?? [];
  if (!hour) return null;
  const at = /^\d/.test(hour) ? Number(hour) : 12;
  return (
    (at < 12 && (half?.toLowerCase() === "pm" || (!half && at < 7)) ? at + 12 : at) * 60 + Number(minute ?? 0)
  );
}
/** The post office opens again tomorrow. */
const CAN_WAIT = /\b(?:parcels?|packages?|letters?|post|library books?|shoes|dry cleaning|returns?|pram)\b/i;
const SHUTS = /\b(?:clos(?:es?|ing)|shuts?|shutting)\b/i;
const MY_FRIEND =
  /^(?:my |our |your )?(?:best )?(?:friend|mate|colleague|coworker|neighbou?r|buddy|pal|helper|assistant) (?<name>\p{L}+)$/u;
/** "See daughter", "pick up Kid", "feed flatmate's cat": the reader is short, and the page speaks to them. */
const THEIR_OWN =
  /(?<before>^(?:[Ss]ee|[Cc]all|[Pp]hone|[Rr]ing|[Vv]isit|[Hh]elp|[Ff]eed|[Mm]eet|[Pp]ick up|[Cc]ollect|[Ff]etch|[Tt]ake|[Dd]rop) |\b(?:with|for|from|to) )(?<who>(?:daughter|son|wife|husband|partner|boyfriend|girlfriend|brother|sister|mother|father|parents|flatmate|housemate|roommate|neighbou?r|friend|ex|boss|[Kk]ids?)\b)(?! \p{Lu})/u;
/** "A strike from 3 pm" is not about the passport from your ex. */
const SMALL = /^(?:the|an?|my|your|our|from|with|for|to|at|of|in|on|by|and|or|before|after)$/i;
const HURT =
  /\b(?:back|ankle|wrist|arm|leg|knee|shoulder|hand|foot|neck|finger|thumb|toe|hip)\b.{0,20}\b(?:went|gone|hurts?|broken?|sprained|twisted|out|killing|agony|plaster|cast|sling)\b|\b(?:hurt|sprained|twisted|broke|broken|pulled|put out|done in|threw out) my\b|\b(?:can['\u2019]?t|cannot|not allowed to) (?:lift|walk|carry|bend|stand|drive)\b/i;
const LIFTING = /\b(?:lift|carry|bend)\b/i,
  SITTING =
    /\b(?:meeting|call|talk|vet|doctor|dentist|physio|hospital|appointment|interview|exam|class|lunch|dinner|coffee|tea|review|demo|pitch)\b/i;
const BEFORE_BED = /\bbefore (?:bed(?:time)?|(?:he|she|they) (?:goes?|go) to (?:bed|sleep)|lights out)\b/i;
const PROMISED = /\bpromised?\b/i;
const NO_TRAINS =
  /\b(?:rail|trains?|tube|metro|bus(?:es)?|trams?)\b.*\bstrikes?\b|\bstrikes?\b.*\b(?:rail|trains?|tube|metro|bus(?:es)?|trams?)\b/i;
const IS_NO_NAME =
  /^(?:(?:the )?(?:he|him|his|she|her|hers|they|them|their|it|us|we)|somebody|someone|anyone|anybody|everyone|everybody)$/i;
const DAY = 24 * 60,
  HALF_DAY = 12 * 60,
  HOUR = 60,
  QUARTER = 15,
  /** Somebody needs you, and nobody can say how long. */
  A_WHILE = 2 * HOUR,
  SOME_TIME = 45,
  EVENING = 16 * HOUR,
  A_SHIFT = 4 * HOUR,
  /** How long before a flight you are at the airport, at the very least. */
  BOARDING = HOUR,
  FAR = 24 * HOUR,
  /** The evening before, the day begins at six. */
  MORNING = 6 * HOUR,
  /** Nobody begins before it without saying so. */
  DAWN = 7 * HOUR,
  SCHOOL_BEGINS = 8.5 * HOUR;

/** Makes a day of what a reader wrote down. Whatever everybody knows about a thing comes from the rules, as for any typed day. */
export function account(before: Day, text: string, told: Told, isTrouble = false): Account {
  return new Accountant(before, text, isTrouble).all(told);
}

class Accountant {
  readonly #before: Day;
  readonly #text: string;
  readonly #isTrouble: boolean;
  readonly #now: Minute;
  readonly #people: People;
  /** Who is who, by the name the reader used. */
  readonly #known = new Map<string, Person>();
  readonly #questions: Question[] = [];
  /** Things without a time. They are asked about when the whole day is known, so that no answer breaks it. */
  readonly #open: { thing: Thing; minutes: Minute }[] = [];
  /** What they say about a thing besides what it is: they can't miss it, or it has moved twice. */
  readonly #remarks = new Map<ToldThing, Remark["means"][]>();
  /** Everything the reader wrote down as a thing. */
  #told: readonly ToldThing[] = [];
  #news: readonly ToldNews[] = [];
  /** What can't happen as planned, so it has to give, whatever the reader thinks of it. */
  #broken = new Set<string>();
  /** The key a thing has on the day, by the key the reader gave it. */
  readonly #keys = new Map<string, string>();
  /** Let you down, and was never more than a name. Nobody asks them for help now. */
  readonly #gone = new Set<string>();

  constructor(before: Day, text: string, isTrouble: boolean) {
    this.#text = text;
    this.#isTrouble = isTrouble;
    this.#before = before;
    this.#now = before.minute < 0 ? MORNING : before.minute;
    this.#people = new People(before, text);
    for (const { key } of before.things) this.#keys.set(key, key);
  }

  all(told: Told): Account {
    const before = this.#before,
      // "Her" is somebody, and nobody can be put on the day as that.
      people = told.people.filter(({ name }) => !IS_NO_NAME.test(name.trim()));
    for (const one of people) this.#meet(one);
    this.#remark(told.things);
    this.#told = told.things;
    this.#news = told.news;
    this.#broken = new Set(told.news.flatMap(({ what, things }) => (what === "off" ? (things ?? []) : [])));
    const { things, travel } = this.#things(told.things);
    const day = {
      ...before,
      travel,
      people: this.#people.all,
      things: this.#counted(told.things, standsOut(before.things, things)),
    };
    const busy = this.#busy(people, day);
    const shock = this.#shock(told.news, day);
    const asked = told.questions.flatMap((one, i): Question[] => {
      const answers = one.answers.slice(0, ANSWERS).map(({ says, news, wishes: asks }) => {
        const wishes = (asks ?? []).flatMap((wish) => this.#wish(wish));
        const shock = news?.length ? this.#shock(news, day) : null;
        return { says: plainly(says), does: { shock, loosen: null, ...(wishes.length ? { wishes } : {}) } };
      });
      // With answers that all do nothing, somebody taps one and waits for something to happen.
      return answers.length < 2 || !answers.some(({ does }) => does.shock ?? does.wishes)
        ? []
        : [
            {
              key: `unclear-${i}`,
              kind: "unclear",
              about: one.about,
              thing: null,
              says: plainly(one.asks),
              answers,
            },
          ];
    });
    const wishes = (told.wishes ?? []).flatMap((one) => this.#wish(one));
    const now = { ...day, people: this.#people.all };
    const whens = this.#askWhen(shock ? applyShock(now, shock) : now, asked);
    const isNew = ({ key }: { key: string }) => !before.things.some((one) => one.key === key);
    return {
      people: this.#people.all.filter((one) => !before.people.includes(one) && !this.#gone.has(one.key)),
      things: day.things.filter(isNew),
      busy,
      travel: travel === before.travel ? null : travel,
      shock,
      ...(wishes.length ? { wishes } : {}),
      questions: [...asked, ...whens, ...this.#questions].slice(0, QUESTIONS),
    };
  }

  #wish({ what, who, thing: given, hold, from: since, until }: ToldWish): Wanted[] {
    const thing = this.#keys.get(given ?? ""),
      from = minuteIn(since);
    switch (what) {
      case "spare": {
        const one = this.#met(who);
        return one && one !== this.#people.you ? [{ kind: "spare", who: one.key }] : [];
      }
      case "keep":
        return thing ? [{ kind: "keep", thing, what: [...HELD[hold ?? "all"]] }] : [];
      case "wait":
        return thing ? [{ kind: "wait", thing }] : [];
      case "home":
        return from === null ? [] : [{ kind: "home", from }];
      case "free":
        return from === null ? [] : [{ kind: "free", from, until: minuteIn(until) ?? MIDNIGHT }];
      case "noDriving":
        return [{ kind: "drive" }];
    }
  }

  /** Somebody who is on the day already, or was named as somebody to be on it. */
  #met(name: string | null | undefined): Person | undefined {
    const low = (name ?? "").trim().toLowerCase();
    return this.#known.get(low) ?? this.#people.all.find((one) => one.key === low || isCalled(one, low));
  }

  /** Whoever goes by this name. "you" is you. Null for nobody at all. */
  #who(name: string | null | undefined, given: Partial<ToldPerson> = {}): Person | null {
    const said = (name ?? "").trim().replace(/['’]s$/, ""),
      low = said.toLowerCase();
    if (!low || /^(?:nobody|no one|none|null)$/.test(low)) return null;
    if (/^(?:you|me|i|myself|yourself)$/.test(low)) return this.#people.you;
    const known = this.#met(said);
    if (known) return known;
    // "My friend jo" is Jo.
    const called = MY_FRIEND.exec(low)?.groups?.name;
    if (called) {
      const friend = this.#who(upper(called), given);
      if (friend) this.#known.set(low, friend);
      return friend;
    }
    const { role = "adult", side = "home" } = given;
    const bare = low.replace(/^(?:my|your|our|the|a|an) /, ""),
      // "Cleaner" for a cleaner. Somebody called Baker has a capital in the words as well.
      isLower =
        !/\p{Lu}/u.test(said.replace(/^(?:My|Your|Our|The) /, "")) ||
        (deskOf(bare) !== null && !this.#text.includes(said) && this.#text.includes(bare));
    const trade = isLower ? deskOf(bare) : null;
    let person =
      (trade ? this.#people.desk(trade, side) : null) ??
      (isLower ? this.#people.find(`my ${bare}`) : null) ??
      (role === "desk"
        ? this.#people.desk(isLower ? `The ${bare}` : said, side)
        : this.#people.find(upper(bare === low ? said : said.slice(said.length - bare.length)), {
            side,
            child: role === "child",
          })) ??
      this.#people.desk(isLower ? `The ${bare}` : said, side);
    // The rules guess from the name alone who somebody is. The reader has read the rest.
    if (
      given.role &&
      !trade &&
      person.role !== "you" &&
      !this.#before.people.includes(person) &&
      person.role !== role
    ) {
      const better = { ...person, role, side };
      this.#people.all[this.#people.all.indexOf(person)] = better;
      person = better;
    }
    this.#known.set(low, person);
    return person;
  }
  #meet(one: ToldPerson) {
    const person = this.#who(one.name, one);
    if (one.helps !== false || !person || person.role !== "adult" || this.#before.people.includes(person))
      return;
    const all = this.#people.all,
      still: Person = { ...person, helps: false };
    all[all.indexOf(person)] = still;
    for (const [name, known] of this.#known) if (known === person) this.#known.set(name, still);
  }
  #everybody = (names: readonly string[] | null | undefined) =>
    (names ?? []).flatMap((name) => this.#who(name) ?? []);

  #things(all: readonly ToldThing[]): { things: Thing[]; travel: Minute } {
    const before = this.#before,
      rows: Row[] = [];
    for (const told of all) {
      const row = this.#row(told, [...before.things, ...rows.map(({ thing }) => thing)]);
      if (row) rows.push(this.#isAllNew(told) ? { ...row, isNew: true } : row);
    }
    // Icing the cake and bringing it there both by two: first the icing, for as long as they said.
    for (const [i, row] of rows.entries()) {
      const next = rows.find(
        ({ thing }, j) =>
          thing.due?.by === row.thing.due?.by &&
          j !== i &&
          // They may name the delivery first.
          (j > i ? !isBroughtLater(thing, row.thing) : isBroughtLater(row.thing, thing)),
      );
      if (!row.thing.due || !next) continue;
      if (row.guessed.length !== false && !isBroughtLater(row.thing, next.thing)) continue;
      const end = row.thing.end - (next.thing.end - next.thing.start),
        start = Math.max(end - (row.thing.end - row.thing.start), 0);
      row.thing = { ...row.thing, start, end, due: { ...row.thing.due, by: end } };
    }
    const planned = [...before.things, ...rows.map(({ thing }) => thing)];
    const { things, travel } = fitted(
      rows.map((row) => ({ ...row, thing: fromHome(row.thing, planned) })),
      { ...before, people: this.#people.all },
      keyOf,
      { isTrouble: this.#isTrouble },
    );
    // A planned day of work has other things in it. A shift that somebody just gave you has not.
    const heavy = new Set(rows.filter(({ thing }) => !thing.light).map(({ thing }) => thing.key));
    return {
      travel,
      things: this.#isTrouble
        ? things.map((one) => (heavy.has(one.key) && one.light ? { ...one, light: false } : one))
        : things,
    };
  }

  /** "The club just got cancelled, so she is out at 3:15" is in the middle of work, and work had not made room for it. */
  #isAllNew = (told: ToldThing) =>
    this.#news.some(
      ({ what, things, from }) =>
        what === "newTime" &&
        things?.includes(told.key) &&
        !!told.start &&
        minuteIn(from) === minuteIn(told.start),
    );

  #row(told: ToldThing, others: readonly Thing[]): Row | null {
    // "Right so tmrw" is the day, and nothing to do in it.
    if (ONLY_A_DAY.test(told.title.trim())) return null;
    const title = titleOf(told.title),
      kind = kindSaid(title);
    const said = this.#who(told.who ?? "you");
    // Neither a child nor a plumber is in charge of your day: you are there with them.
    const doer = said?.role === "child" || said?.role === "desk" ? this.#people.you : said;
    const guests = this.#everybody(told.with).filter((one) => one !== doer && one.role !== "you");
    if (said && said !== doer) guests.push(said);
    const desk = deskOf(title);
    if (desk && doer?.role === "you" && !guests.some(({ role }) => role === "desk"))
      guests.push(this.#people.desk(desk, "home"));
    const others_ = [...new Set(guests)],
      child = others_.find(({ role }) => role === "child");
    const { place, where } = this.#place(told, title, child);
    // Whoever comes to your door "between 1 and 5" can be asked for another hour, unless they said that it can't be.
    const comes = desk !== null && told.place === "home" && !CANT_MOVE.test(told.said),
      isFirm =
        (told.fixed === true && !comes && (this.#isTrouble || !this.#broken.has(told.key))) ||
        nobodyMoves(title);
    // "Mom's cardiologist": she is the one who can't be somebody else. Whoever goes with her can.
    const isTheirs =
      place === "clinic" &&
      others_.some(({ role, helps, name }) => role === "adult" && helps === false && isNamedIn(title, name));
    const usual = firmOf(title, place, others_).filter((what) => what !== "who" || !isTheirs),
      // A promise to a child can still be broken when nothing else works. Then the plan says so.
      isPromise = isFirm && child !== undefined && !nobodyMoves(title) && PROMISED.test(told.said),
      // Swimming club and football practice begin when they begin.
      isClub = child !== undefined && /^(?:gym|pool)$/.test(kind?.place ?? place) && !!told.start,
      firm = isFirm
        ? firmly(usual, others_).filter((what) => what !== "today" || !isPromise)
        : isClub
          ? [...usual, "time" as const]
          : usual;
    // "Needs 3 hours of icing". Only a length that they gave counts, a model can make one up.
    const said_ =
        told.minutes && new Words(this.#text).lengths().includes(told.minutes) ? told.minutes : null,
      // Taken there and picked up again later: nobody sits outside in between.
      isBrought = isDropped(told, this.#told),
      // He lands at quarter past one, and it is a forty minute drive back.
      drive = /^(?:pick up|collect|fetch)\b/i.test(title)
        ? /\b(\d+) ?min(?:ute)?s? (?:drive|away)\b/i.exec(told.said)?.[1]
        : null,
      isDrive = !!drive && !!told.start && !told.end,
      minutes =
        said_ ??
        (isDrive ? QUARTER + Number(drive) : null) ??
        (isBrought || isFetchedAgain(told, this.#told) || (!told.start && !!told.by && BRINGS.test(title))
          ? Math.min(SOME_TIME, kind?.minutes ?? SOME_TIME)
          : (kind?.minutes ?? (/^let\b.* (?:in|out)$/i.test(title) ? QUARTER : SOME_TIME)));
    // Four hours alone is the most, and that is up at noon.
    const breakAt =
      told.start || told.by || !isForAnimal(title) ? null : (aloneUntil(told.said, this.#told)?.at ?? null);
    const key = keyOf(title, others);
    this.#keys.set(told.key, key);
    const plain: Thing = {
      key,
      title,
      place,
      where,
      start: 0,
      end: 0,
      doer: doer?.key ?? null,
      with: others_.map((one) => one.key),
      weight: isFirm ? 3 : (kind?.weight ?? (child ? 2 : 1)),
      firm: [
        ...new Set([
          ...firm,
          ...(this.#isTrouble && others_.length ? this.#onlyMe() : []),
          // "I have to be the one in the car with him"
          ...(HAS_TO_BE_ME.test(told.said) ? ["who" as const] : []),
          ...(isAnyMinute(told) || isHandedIn(told) ? ["time" as const] : []),
          ...(isAnyMinute(told) || isHandedIn(told) || isForAnimal(title) || BIG_BIRTHDAY.test(title)
            ? ["today" as const]
            : []),
          ...(breakAt === null ? [] : ["time" as const]),
          // Nobody skips a whole shift to let the dog out. Somebody else does that.
          ...(this.#told.some((one) => aloneUntil(one.said, this.#told)?.while === told)
            ? ["today" as const]
            : []),
        ]),
      ],
      light:
        (kind?.light ?? false) ||
        isAnyMinute(told) ||
        comesBy(told) ||
        /['’]s visit$/i.test(title) ||
        // You turn the key, and are at work there from then on.
        (doer?.role === "you" && !told.end && OPENS_UP.test(title)),
      state: "on",
      stuck: null,
      ...(place === "airport" && kind?.place === "airport" ? { early: BOARDING } : {}),
      ...(isThereBefore(told) ? { early: minuteIn(told.start)! - minuteIn(told.by)! } : {}),
      ...(isFirm && CANT_MOVE.test(this.#text) ? { sure: true } : {}),
    };
    const thing = (this.#remarks.get(told) ?? [])
      .filter((means) => means !== "matters")
      .reduce(remarked, plain);
    // "Mum has to be at the airport at ten" is when you arrive, and not when you leave.
    const isArrival =
        (!told.end && others_.length > 0 && DRIVE.test(title) && BE_THERE.test(told.said)) || isBrought,
      // "Asleep by 9 until at least 2" begins at nine.
      isBegun = (minuteIn(told.by) ?? MIDNIGHT) < (minuteIn(told.end) ?? 0),
      start = isArrival ? null : (minuteIn(told.start ?? (isBegun ? told.by : null)) ?? breakAt),
      by =
        this.#readyToHandIn(told) ??
        minuteIn(told.by) ??
        (start === null ? minuteIn(isArrival ? told.start : told.end) : null);
    // "The car won't be ready until 6": a short errand, and not before six.
    if (start !== null && !told.end && this.#isTrouble && isFetched(title) && IS_DONE.test(told.said)) {
      const errand: Thing = {
        ...thing,
        start,
        end: start + QUARTER,
        firm: [...new Set([...firm, "time" as const])],
      };
      const begins = soonestFree({ ...this.#before, things: [...others] }, nothing(""), errand);
      return {
        thing: { ...errand, start: begins, end: begins + QUARTER },
        guessed: { start: false, end: false },
      };
    }
    const closes = isInVisitingHours(told) ? minuteIn(told.end) : null;
    if (start !== null && closes !== null && closes - start > HOUR)
      return {
        thing: {
          ...{ ...thing, start, end: start + HOUR, due: { by: closes, to: null } },
          firm: firm.filter((what) => what !== "time"),
        },
        guessed: { start: false, end: false },
      };
    if (start !== null) {
      // "Drop off is 5 to 6": a few minutes, and the last ones will do.
      const end = minuteIn(told.end);
      return {
        thing: {
          ...thing,
          start: isHandedIn(told) ? end! - QUARTER : start,
          end: end === null ? start + minutes : end > start ? end : end + nextTurn(start, end),
          ...(end !== null && others_.some(({ role }) => role !== "child") ? { whole: true as const } : {}),
        },
        // Nobody shortens a wedding so that there is time for a funeral.
        guessed: { start: false, end: end === null && !isFirm && said_ === null && !isDrive },
      };
    }
    const now = nowIn(this.#before);
    // "It is half past nine and I'm on shift till three": they are there now, and nobody has to guess when that began.
    const isThere =
      IS_AT_IT.test(told.said) ||
      // The reader may have copied who else is there, and not until when.
      (thing.place === "work" &&
        [...this.#text.matchAll(AT_IT_UNTIL)].some(({ groups }) =>
          new Words(groups!.till!).hours().has((by ?? -1) % HALF_DAY),
        ));
    if (by !== null && now >= DAWN && by - now >= HOUR && isThere && !told.start)
      return {
        thing: {
          ...thing,
          // Their word for it, and the one that says that nobody walks out of it.
          title: /\bshift\b/i.test(this.#text) ? thing.title.replace(/^work\b/i, "Shift") : thing.title,
          ...{ start: now, end: by },
        },
        guessed: { start: false, end: false },
      };
    if (by !== null) {
      // "On shift til 12.30": nobody said that it began in the middle of the night.
      const begins =
          by - minutes < DAWN && by - HOUR > DAWN && !NIGHTS.test(this.#text) ? DAWN : by - minutes,
        at = { start: Math.max(begins, 0), end: by };
      return {
        thing:
          minuteIn(told.by) === null
            ? { ...thing, ...at, ours: true }
            : this.#dueBy(
                { ...thing, ...at, ...(said_ === null ? {} : { whole: true as const }) },
                told.said,
              ),
        // Before bed is before bed, and not at breakfast.
        guessed: {
          start: !BEFORE_BED.test(told.said),
          end: false,
          ...(said_ === null ? {} : { length: false }),
        },
      };
    }
    if (!isTheWay(title)) this.#open.push({ thing, minutes });
    return null;
  }

  /** "My boss Vilma wants the report by 4": it is ready then, and only Vilma can say that later is fine too. */
  #dueBy(thing: Thing, said: string): Thing {
    // The reader may have copied only "the report by 4", and who wants it stands right before that.
    const clause = this.#text.split(/[,;\n]|\. /).find((one) => one.includes(said)) ?? said,
      words = clause.replace(/,? (?:by|before|until|till|no later than|at the latest)\b.*$/i, "");
    const wants = deadlineIn(words, this.#people).to ?? waitsFor(thing.title, this.#people),
      // "Still needs icing" is nobody called Still.
      isSomebody =
        wants !== null &&
        (this.#before.people.includes(wants) ||
          [...this.#known.values()].includes(wants) ||
          clause.includes(wants.name) ||
          new RegExp(`\\b(?:my|our|the) ${literal(wants.name.replace(/^(?:The|Your) /, ""))}\\b`, "i").test(
            clause,
          )),
      to = isSomebody ? wants : null;
    if (wants && !isSomebody) this.#gone.add(wants.key);
    const isAdult = to !== null && to.key !== thing.doer && (to.role === "adult" || to.role === "desk");
    return {
      ...thing,
      with: isAdult ? [...new Set([...thing.with, to.key])] : thing.with,
      // They can't miss it, and can still do it sooner.
      firm: thing.firm.filter((what) => what !== "time"),
      due: {
        ...{ by: thing.end, to: isAdult ? to.key : null },
        ...(SHUTS.test(clause) && CAN_WAIT.test(thing.title) && !isAdult ? { shuts: true as const } : {}),
      },
    };
  }

  #place(told: Pick<ToldThing, "place" | "where">, title: string, child: Person | undefined) {
    const { place } = told,
      known = placeOf(title, child, undefined);
    if (place === "home") return { place, where: HOME };
    if (place === "online") return { place, where: "Online" };
    // Nobody takes the children to a restaurant at seven in the morning, unless they say so.
    if (place === "food" && child && !told.where && /\bbreakfast\b/i.test(title))
      return { place: "home" as const, where: HOME };
    const said = told.where?.trim();
    const where =
      said && said.toLowerCase() !== place ? upper(said) : known.place === place ? known.where : WHERE[place];
    return { place, where };
  }

  /** "Recital 5pm, can't miss it": a remark is about the thing they named just before it. */
  #remark(all: readonly ToldThing[]) {
    const words = new Words(this.#text);
    const spans = all.flatMap((told) => words.spansOf(told.said).map(({ from }) => ({ told, from })));
    for (const { from, means } of remarksIn(this.#text)) {
      const [last] = spans.filter((one) => one.from < from).sort((a, b) => b.from - a.from);
      if (last) this.#remarks.set(last.told, [...(this.#remarks.get(last.told) ?? []), means]);
    }
  }
  /** What moved twice already counts for more than it would, and is still not what the day is about. */
  #counted(all: readonly ToldThing[], things: readonly Thing[]): Thing[] {
    const keys = all
      .filter((told) => this.#remarks.get(told)?.includes("matters"))
      .map(({ key }) => this.#keys.get(key));
    return things.map((one) => (keys.includes(one.key) ? remarked(one, "matters") : one));
  }

  /**
   * Nobody said when. For each such thing up to three times at which people do it and nothing else is on, with the way
   * there. No answer takes the time that another question offers first, so they can tap the first answer everywhere.
   */
  #askWhen(day: Day, asked: readonly Question[]): Question[] {
    const taken = asked.flatMap(({ answers }) => placedBy(day, answers[0]?.does.shock ?? null));
    const firsts: { open: Thing; minutes: Minute; first: Thing }[] = [];
    for (const { thing, minutes } of this.#open) {
      const [first] = this.#free(day, thing, minutes, [...taken, ...firsts.map((one) => one.first)]);
      if (first) firsts.push({ open: thing, minutes, first });
    }
    return firsts.flatMap(({ open, minutes, first }): Question[] => {
      const others = firsts.flatMap((one) => (one.first === first ? [] : [one.first])),
        free = this.#free(day, open, minutes, [...taken, ...others]);
      const times = [...new Set([free[0], free[Math.floor(free.length / 2)], free.at(-1)])].flatMap(
        (one) => one ?? [],
      );
      return times.length < 2
        ? []
        : [
            {
              ...{ key: `when-${open.key}`, kind: "when", about: open.title, thing: null },
              says: whenIs(open),
              answers: times.map((one) => ({
                says: clock(one.start),
                does: { shock: { ...nothing(""), add: [one] }, loosen: null },
              })),
            },
          ];
    });
  }
  /** The thing at every half hour at which it breaks nothing. What takes a few minutes fits in between. */
  #free(day: Day, thing: Thing, minutes: Minute, taken: readonly Thing[]): Thing[] {
    const hours = kindOf(thing.title)?.hours;
    const usual = this.#freeIn(day, thing, minutes, taken, hours ?? [9 * HOUR, 19 * HOUR]);
    // A full day still has its edges.
    return usual.length || hours ? usual : this.#freeIn(day, thing, minutes, taken, [7 * HOUR, 22 * HOUR]);
  }
  #freeIn(
    day: Day,
    thing: Thing,
    minutes: Minute,
    taken: readonly Thing[],
    [from, to]: readonly [Minute, Minute],
  ): Thing[] {
    // What only has a deadline makes room for sleep, or somebody else does it.
    const others = [...day.things, ...taken].filter((one) => !(isSleep(thing) && isDoneBy(one))),
      before = new Set(saysOf({ ...day, things: others })),
      last = this.#readyFor(thing, others);
    const free: Thing[] = [];
    for (
      let at = Math.max(from, Math.ceil(this.#now / HOUR) * HOUR);
      at <= to;
      at += minutes <= 20 ? QUARTER : 30
    ) {
      const one = { ...thing, start: at, end: at + minutes };
      if (
        one.end <= last &&
        isInThatTown(one, others) &&
        others.every((other) => other.end <= at || other.start >= one.end) &&
        saysOf({ ...day, things: [...others, one] }).every((says) => before.has(says))
      )
        free.push(one);
    }
    return free;
  }

  /** "24 cupcakes, drop off is 5 to 6": they are made in time for the drop off, and that is over at six. */
  #readyToHandIn({ title, by, start }: ToldThing): Minute | null {
    const what = MADE_FOR_IT.exec(title)?.[1];
    if (!what || !by || start) return null;
    const next = this.#told.find(
      (one) => one.start === by && isHandedIn(one) && one.title.toLowerCase().includes(what.toLowerCase()),
    );
    return next ? minuteIn(next.end)! - QUARTER - this.#before.travel : null;
  }

  /** Nobody wraps the present when the birthday dinner is over. */
  #readyFor(thing: Thing, others: readonly Thing[]): Minute {
    if (!FOR_A_PARTY.test(thing.title)) return Infinity;
    const party = others.find(({ title, place }) => A_PARTY.test(title) || place === "party");
    return party ? party.start - this.#before.travel : Infinity;
  }

  /** When those who can help are not free. */
  #busy(people: readonly ToldPerson[], day: Day): Account["busy"] {
    return people.flatMap((one) => {
      const who = this.#who(one.name),
        from = minuteIn(one.from),
        until = minuteIn(one.until);
      if (!who || (from === null && until === null)) return [];
      const why =
        from !== null && until !== null
          ? `${who.name} is only free between ${clock(from)} and ${clock(until)}.`
          : from !== null
            ? `${who.name} is not free before ${clock(from)}.`
            : `${who.name} is only free until ${clock(until!)}.`;
      const gone = [
        { from: this.#now, until: from ?? 0 },
        { from: until ?? DAY, until: DAY },
      ].filter(
        (span) =>
          span.until > span.from &&
          // What they are in already, they have time for.
          !day.things.some(
            (t) =>
              (t.doer === who.key || t.with.includes(who.key)) && t.start < span.until && t.end > span.from,
          ),
      );
      return [
        {
          who: who.key,
          blocks: gone.map((span, i) => ({
            ...span,
            key: `${who.key}-busy${i ? `-${i + 1}` : ""}`,
            who: who.key,
            where: null,
            why,
          })),
        },
      ];
    });
  }

  /** Everything that happened, as one shock. Null when it comes to nothing. */
  #shock(news: readonly ToldNews[], day: Day): Shock | null {
    const shock = nothing(sentence(news.find(({ what }) => what !== "nothing")?.why ?? ""));
    for (const one of news) this.#hear(one, day, shock, news);
    const isEmpty =
      !shock.blocks.length &&
      !shock.add.length &&
      !shock.move.length &&
      !shock.stuck.length &&
      !shock.gone?.length &&
      shock.travel === null;
    return isEmpty ? null : shock;
  }

  #hear(news: ToldNews, day: Day, shock: Shock, all: readonly ToldNews[]): void {
    const why = sentence(news.why),
      from = minuteIn(news.from),
      until = minuteIn(news.until);
    const things = (news.things ?? []).flatMap((key) =>
      day.things.filter((one) => one.key === this.#keys.get(key)),
    );
    switch (news.what) {
      case "cannot": {
        const who = this.#who(news.who ?? "you");
        if (!who || who.role === "desk") return;
        if (who.role === "you" && CAR_IS_AWAY.test(news.said) && !all.some(({ what }) => what === "noRide"))
          return this.#hear({ ...news, what: "noRide" }, day, shock, all);
        if (who.role === "you" && CAR_IS_AWAY.test(news.said)) return;
        // "I cannot lift anything" is about the feed, and not about the whole day.
        if (who.role === "you" && LIFTING.test(news.said) && things.length)
          return this.#hear({ ...news, what: "off" }, day, shock, all);
        // A sitter who is off sick is not on your day. Whoever has to be looked after now is, and that is news of its own.
        const isIn =
          who.role === "you" || day.things.some((t) => t.doer === who.key || t.with.includes(who.key));
        if (!isIn && all.some(({ what }) => what === "minding")) {
          if (!this.#before.people.includes(who)) this.#gone.add(who.key);
          return;
        }
        // "Mom is still at the depot at 3:15": that is where you pick her up, and she has no way to go to it.
        const isFetchedThere = day.things.some(
          (t) =>
            who.role !== "you" &&
            t.doer !== who.key &&
            t.with.includes(who.key) &&
            FETCH.test(t.title) &&
            t.place !== "home" &&
            t.start >= (from ?? 0) &&
            (until === null || until <= t.end),
        );
        if (isFetchedThere && (news.where || news.place)) return;
        // "I overslept till half past eight", and it is half past eight. That is over, and does not go on until the evening.
        const isOver = from === null && until !== null && until <= this.#now && WAS.test(news.said),
          first = Math.min(until ?? 0, ...day.things.filter((t) => t.doer === who.key).map((t) => t.start));
        if (isOver && first === until) return;
        const begins = isOver ? first : (from ?? this.#now);
        const longer =
          who.role === "you" && until !== null && news.place === "work"
            ? day.things.find((t) => t.doer === "you" && t.place === "work" && t.end === begins)
            : undefined;
        if (longer) {
          shock.move.push({ thing: longer.key, start: longer.start, end: ends(longer.start, until) });
          return;
        }
        // Whoever overslept is up some time in the morning. The wedding at two goes on.
        const isUpLater = until === null && from === null && who.role !== "you" && OVERSLEPT.test(news.said),
          lasts = isUpLater ? Math.max(begins, 9 * HOUR) + A_WHILE : ends(begins, until);
        // "Woke up late, and I had a nine o'clock" is one thing that went wrong, told twice.
        if (shock.blocks.some((one) => one.who === who.key && one.from === begins && one.until === lasts))
          return;
        if (who.role === "you" && isTheThingItself(day.things, { from: begins, until: lasts })) return;
        shock.blocks.push({
          key: `cannot-${shock.blocks.length + 1}`,
          who: who.key,
          from: begins,
          until: lasts,
          where: news.place === "home" ? HOME : (news.where ?? null),
          why,
        });
        return;
      }
      case "needed":
      case "minding":
        return this.#beThere(news, day, shock);
      case "newTime":
        if (this.#schoolEndsEarly(news, things, day, shock)) return;
        if (from !== null && this.#comesOver(news, things, from, day, shock)) return;
        if (
          this.#getsItBack(
            news,
            things.find(({ title }) => isLeft(title)),
            day,
            shock,
          )
        )
          return;
        for (const thing of things) {
          const { key, start, end } = thing;
          // "I won't be out before three" is when it ends.
          const over = NOT_OVER.test(news.said) ? (until ?? from) : null;
          if (over !== null && over !== start) {
            shock.move.push({ thing: key, start, end: ends(start, over) });
            continue;
          }
          // The cake shop closes at ten today, and you were going at eleven.
          const shut = from === null || until === null ? (until ?? from) : null;
          if (shut !== null && shut <= start && SHUTS.test(news.said)) {
            shock.move.push({ thing: key, start: Math.max(shut - (end - start), 0), end: shut });
            continue;
          }
          // "She won't be here before two" is from two.
          const isNotBefore = from === null && NOT_BEFORE.test(news.said),
            begins = from ?? (isNotBefore ? until! : start);
          if (isNotBefore) {
            shock.move.push({ thing: key, start: begins, end: begins + end - start });
            continue;
          }
          // "The match moved to ten" says no end. Models write the old one down, and an hour becomes three.
          const stops = until === end && !this.#saysEnd(news.said, end) ? null : until;
          // A deadline that moves is when it has to be done, and not when you start.
          if (from !== null && stops === null && (isDoneBy(thing) || DEADLINE.test(news.said))) {
            shock.move.push({ thing: key, start: Math.max(begins - (end - start), 0), end: begins });
            continue;
          }
          // A meeting that moves takes as long as before. A shift that starts at another time still ends when it ends.
          const same = end - start >= A_SHIFT && end > begins ? end : begins + end - start;
          shock.move.push({ thing: key, start: begins, end: stops === null ? same : ends(begins, stops) });
        }
        return;
      case "off": {
        // A nursery that is shut is a child at home, and not only a way you don't have to go.
        const child = this.#people.all.find(
          ({ key, role }) =>
            role === "child" && things.some((t) => t.place === "school" && t.with.includes(key)),
        );
        // "Closing at one" is when somebody has to be there, and not how long it is shut.
        const shuts = CLOSES_AT.test(news.said) ? minuteIn(news.from ?? news.until) : null,
          then = shuts === null ? {} : { what: "needed" as const, from: written(shuts), until: null };
        if (child && this.#noSchool({ ...news, ...then, place: "school" }, child, day, shock)) return;
        // The power is back at four, and the dentist is at half past.
        const isDark = DARK.test(news.said);
        const hit = things.filter(
          (t) =>
            t.start < (until ?? FAR) &&
            t.end > (from ?? 0) &&
            // You leave the house in the dark as well.
            !(isDark && (isLift(t.title) || /^go(?:ing)? to\b/i.test(t.title))),
        );
        // With a bad back you don't do it at any hour today, and somebody else still can.
        if (/^(?:you|me|i)$/i.test(news.who ?? "you") && HURT.test(news.said) && hit.length) {
          // Whoever can't lift can still sit in a meeting.
          const isHeavy = hit.filter(({ title }) => !SITTING.test(title));
          const isOnlyHeavy = LIFTING.test(news.said) && isHeavy.length > 0;
          for (const { key } of isOnlyHeavy ? isHeavy : hit)
            shock.blocks.push({
              key: `cannot-${shock.blocks.length + 1}`,
              who: "you",
              from: from ?? 0,
              until: until ?? FAR,
              where: null,
              about: key,
              ...(isOnlyHeavy ? { only: true as const } : {}),
              why,
            });
          return;
        }
        // Down until noon is down at nine as well. So it is the place that they can't be at, and no hour before that helps.
        const isBackLater = from === null && until !== null && until > this.#now && until < MIDNIGHT,
          shut = isBackLater ? hit.filter((t) => t.doer === "you" && t.where !== HOME) : [];
        for (const where of new Set(shut.map((t) => (t.place === "online" ? ONLINE : t.where))))
          shock.blocks.push({
            key: `cannot-${shock.blocks.length + 1}`,
            who: "you",
            from: this.#now,
            until: until ?? DAY,
            where: null,
            not: where,
            why,
          });
        shock.stuck.push(...hit.flatMap((t) => (shut.includes(t) ? [] : [{ thing: t.key, why }])));
        // The car stays at the garage, and later you were going to drive it to your mum's.
        if (!hit.some(({ title }) => FETCH.test(title) && CAR.test(title))) return;
        const drives = day.things.filter(
          (t) => t.state === "on" && t.doer === "you" && /^drive\b/i.test(t.title) && !hit.includes(t),
        );
        shock.stuck.push(...drives.map(({ key }) => ({ thing: key, why })));
        shock.rides = [...(shock.rides ?? []), ...drives.map(({ key }) => key)];
        return;
      }
      case "noRide": {
        if (CAN_DRIVE.test(news.said) && !NOT.test(news.said)) return;
        // "Mum can get him but she doesn't drive": that says nothing about your own car.
        if (THEY_DO_NOT_DRIVE.test(news.said)) return;
        // Whoever has no money for a taxi takes the bus, as every day.
        if (NO_MONEY.test(news.said)) return;
        // They bring it there themselves today, so the rest of the day was planned without it.
        if (
          this.#getsItBack(
            news,
            day.things.find(({ title }) => isLeft(title) && CAR.test(title)),
            day,
            shock,
          )
        )
          return;
        // Whoever comes to you, and whatever is on a screen, needs no car.
        const lost = this.#wayLost(news, things, day),
          loads = FOR_WORK.test(news.said) ? lost.filter(({ title }) => A_LOAD.test(title)) : [],
          away = lost.filter((one) => !loads.includes(one)),
          back = until ?? tillIn(news.said);
        // Nobody brings a wardrobe in a taxi. It goes when the van is back, or on another day.
        for (const { where } of back === null ? [] : loads)
          shock.blocks.push({
            key: `cannot-${shock.blocks.length + 1}`,
            ...{ who: "you", from: this.#now, until: back!, where: null, not: where, why },
          });
        if (back === null) shock.stuck.push(...loads.map(({ key }) => ({ thing: key, why })));
        shock.stuck.push(...away.map(({ key }) => ({ thing: key, why })));
        shock.rides = [...(shock.rides ?? []), ...away.map(({ key }) => key)];
        return;
      }
      case "slower":
        if (HOW_FAR.test(news.said) && !LONGER.test(news.said)) return;
        if (news.minutes) shock.travel = Math.min(news.minutes, FAR);
    }
  }

  /** Somebody needs you, or somebody has to be with the children. Either way it is on your day now, and somebody has to do it. */
  #beThere(news: ToldNews, day: Day, shock: Shock) {
    const from = this.#from(news);
    // They wrote it down as a thing already.
    const written = day.things.filter(
      ({ key, doer, start }) =>
        doer === "you" && start >= from && (news.things ?? []).some((one) => this.#keys.get(one) === key),
    );
    const isNew = (one: Thing) => !this.#before.things.includes(one);
    if (news.what === "needed" && written.some(isNew)) return;
    const given = this.#who(news.who ?? "you") ?? this.#people.you,
      listed = this.#everybody(news.with);
    // "Mum has to be at the airport at ten" is about Mum. She is who needs somebody, and not who does it.
    const isAboutThem = news.what === "needed" && !listed.length && given.role !== "you";
    const [said, needy] = isAboutThem ? [this.#people.you, [given]] : [given, listed];
    const who = said.role === "child" || needy.includes(said) ? this.#people.you : said,
      // The one who needs somebody, and not whoever let you down.
      others = needy.filter((one) => one !== who && !(news.what === "minding" && isAtTheVet(day, one)));
    // The sitter was for the child. A dog that you take to the vet needs nobody at home.
    if (news.what === "minding" && needy.length && !others.length) return;
    // You are with your mum already while you drive her to the airport.
    const isWithThem = (one: Thing) =>
      one.doer === "you" && others.length > 0 && others.every(({ key }) => one.with.includes(key));
    if (news.what === "needed" && day.things.some((one) => isNew(one) && isWithThem(one))) return;
    // From when somebody would have been there.
    const missed = news.what === "minding" ? this.#comesNoMore(news, day, shock) : 0;
    const child = others.find(({ role }) => role === "child");
    if (child && this.#noSchool(news, child, day, shock)) return;
    const isMinding = news.what === "minding",
      isWork = !isMinding && (news.place === "work" || said.key === "work" || others.some(isTheJob));
    const names = list(others.map(({ name }) => inside(name))) || "them";
    // Until somebody fetches them they are at school, or with whoever has them.
    const fetched = day.things.find(
      (one) =>
        one.where !== HOME &&
        one.with.includes(child?.key ?? "") &&
        FETCH.test(one.title) &&
        !BRING.test(one.title),
    );
    const missing = isMinding ? whileYouAreOut(day, Math.max(from, missed, fetched?.end ?? 0)) : null;
    // Told the evening before, nobody has to be anywhere in the middle of the night.
    // "My sitter cancelled" has no hours. Models write down nine to nine, and that is the whole day with nobody to help.
    const isSaid = (at?: string | null) => !isMinding || (!!at && /\d|noon|midday|midnight/i.test(news.said));
    const start = news.from && isSaid(news.from) ? from : (missing?.start ?? Math.max(from, nowIn(day))),
      until = isSaid(news.until) ? minuteIn(news.until) : null;
    const end = until === null ? (missing?.end ?? start + A_WHILE) : ends(start, until);
    if (others.length && others.every(({ role }) => role === "desk") && !isWork) {
      const isExpected = day.things.some(
        (t) => others.some(({ key }) => t.with.includes(key)) && t.end > start,
      );
      if (!isExpected) shock.add.push(this.#letIn(others, start, until, day));
      return;
    }
    // Somebody else was going to, and has let you down. It is on the day already.
    const theirs = day.things.find(
      (one) =>
        one.doer !== null &&
        one.doer !== "you" &&
        one.with.some((key) => others.some((other) => other.key === key)) &&
        one.start <= start + SOME_TIME &&
        one.end >= Math.min(end, one.end) - SOME_TIME &&
        one.end > start,
    );
    if (isMinding && theirs) {
      const { doer } = theirs;
      shock.blocks.push({
        ...{ key: `${doer}-cannot`, who: doer!, from: this.#now, until: DAY, where: null },
        why: sentence(news.why),
      });
      return;
    }
    if (news.what === "needed" && others.length && news.where && news.from && DRIVE.test(news.said)) {
      shock.add.push(this.#takeThem(others, news, from, day));
      return;
    }
    const title = isMinding
      ? `Look after ${names}`
      : isWork
        ? "Work"
        : others.length
          ? `Be with ${names}`
          : upper(news.where ?? "Be there");
    const { place, where } = isMinding
      ? { place: "home" as const, where: HOME }
      : this.#place(
          isWork
            ? { place: "work", where: null }
            : {
                place: news.place ?? "other",
                where: news.where ?? (others.length ? `${upper(names)}'s` : "Somewhere else"),
              },
          title,
          undefined,
        );
    const thing: Thing = {
      key: keyOf(title, [...day.things, ...shock.add]),
      title,
      place,
      where,
      start,
      end,
      doer: who.role === "adult" || who.role === "you" ? who.key : "you",
      with: isWork ? [] : others.map(({ key }) => key),
      weight: 3,
      firm: this.#firm(),
      light: isMinding,
      state: "on",
      stuck: null,
    };
    const isThere = [...day.things, ...shock.add].some(
      (one) => one.title === title && one.start <= end && one.end >= start,
    );
    if (isThere) return;
    shock.add.push(thing);
    // The creche is shut all day, and everybody knows how long that is.
    const isAllDay = isMinding && SCHOOL.test(news.said) && /\b(?:clos\w+|shut|strike)\b/i.test(news.said);
    if (until === null && !isAllDay && !this.#questions.some(({ kind }) => kind === "howLong"))
      this.#askHowLong(thing, day);
  }

  /** Whoever needs you needs you then and there. */
  #firm = (): Firm[] => ["time", "place", "today", ...this.#onlyMe()];
  /** "It has to be me" is about who. */
  #onlyMe = (): Firm[] => (ONLY_ME.test(this.#text) ? ["who"] : []);

  /**
   * "The babysitter comes at 7" is not on the day any more when the babysitter has cancelled, and nobody asks them to help.
   * Says from when they would have been there.
   */
  #comesNoMore(news: ToldNews, day: Day, shock: Shock): Minute {
    const missing = this.#people.all.filter(
      ({ name, role }) =>
        role !== "you" && role !== "child" && isIn(news.said, name.replace(/^(?:the|your|my) /i, "")),
    );
    const gone = day.things.filter(
      ({ title, doer, with: others }) =>
        missing.some(
          (one) =>
            (doer === one.key || others.includes(one.key)) &&
            (COMES.test(title) || isCalled(one, title.toLowerCase())),
        ) ||
        // "Babysitter at 6", and nobody wrote down that this is somebody.
        (SITTER.test(title) && isIn(news.said, title)),
    );
    if (!gone.length) return 0;
    shock.gone = [...(shock.gone ?? []), ...gone.map(({ key }) => key)];
    for (const { key } of missing)
      shock.blocks.push({
        ...{ key: `${key}-cannot`, who: key, from: this.#now, until: DAY, where: null },
        why: sentence(news.why),
      });
    return Math.min(...gone.map(({ start }) => start));
  }

  /**
   * School is shut, or it calls because a child is ill. The child is at home until school would have been over, and somebody
   * is with them. Whoever would have brought or fetched them does not have to, unless they are there already.
   */
  #noSchool(news: ToldNews, child: Person, day: Day, shock: Shock): boolean {
    if (news.place !== "school" && !SCHOOL.test(news.said)) return false;
    const trips = day.things.filter(
      (one) => one.state === "on" && one.place === "school" && one.with.includes(child.key),
    );
    const isThere = news.what === "needed" && news.place === "school",
      // Told the evening before, "get Leo now" is once there is anybody at school to get.
      from = isThere && !news.from ? Math.max(this.#from(news), SCHOOL_BEGINS) : this.#from(news),
      fetch = trips.findLast(({ title, end }) => FETCH.test(title) && end > from);
    if (!isThere && !trips.length) return false;
    let home = trips[0] && !isThere ? Math.max(Math.min(from, trips[0].start), this.#now) : from;
    if (isThere) {
      const minutes = fetch ? fetch.end - fetch.start : 15;
      if (fetch) shock.move.push({ thing: fetch.key, start: from, end: from + minutes });
      else shock.add.push(this.#fetch(child, from, minutes, day));
      home = from + minutes + day.travel;
    }
    const until = minuteIn(news.until) ?? Math.max(fetch?.end ?? trips.at(-1)?.end ?? 0, home + A_WHILE);
    const title = `Look after ${inside(child.name)}`;
    shock.blocks.push({
      key: `${child.key}-home`,
      who: child.key,
      from: home,
      until: Math.max(until, DAY),
      where: HOME,
      why: sentence(news.why),
    });
    shock.add.push({
      ...this.#fetch(child, home, until - home, day),
      ...{ key: keyOf(title, day.things), title, place: "home", where: HOME, light: true },
    });
    return true;
  }
  /** "School closes at noon" is not a new time for bringing them there. It is one for fetching them. */
  #schoolEndsEarly(news: ToldNews, things: readonly Thing[], day: Day, shock: Shock): boolean {
    const [brought] = things,
      at = minuteIn(news.from) ?? minuteIn(news.until);
    if (!brought || at === null || !SCHOOL.test(news.said) || !BRING.test(brought.title)) return false;
    const child = this.#people.all.find(({ key, role }) => role === "child" && brought.with.includes(key));
    if (!child || at <= brought.end) return false;
    const fetch = day.things.find(
      (one) =>
        one.start > brought.end &&
        FETCH.test(one.title) &&
        (!one.with.length || one.with.includes(child.key)),
    );
    if (fetch) shock.move.push({ thing: fetch.key, start: at, end: at + fetch.end - fetch.start });
    else shock.add.push(this.#fetch(child, at, QUARTER, day));
    return true;
  }
  /** "The car won't be ready until 6." Bringing it there stays as it is. Getting it back is at six, or as soon as you can. */
  #getsItBack(news: ToldNews, left: Thing | undefined, day: Day, shock: Shock): boolean {
    if (!left || !IS_DONE.test(news.said)) return false;
    const ready = [news.from, news.until].map(minuteIn).find((at) => at !== null && at >= left.end);
    if (ready === undefined || ready === null) return false;
    const back = fetching(day, news.said, left);
    if (back && back.start !== ready && this.#before.things.includes(back))
      shock.move.push({ thing: back.key, start: ready, end: ready + back.end - back.start });
    if (back) return true;
    const errand = fetchedAt(day, shock, news.said, ready, left);
    if (!errand) return false;
    shock.add.push({ ...errand, key: keyOf(errand.title, [...day.things, ...shock.add]) });
    return true;
  }
  /** The plumber can only come at two. You had a call with them, and that is not what is at two now: somebody has to let them in. */
  #comesOver(news: ToldNews, things: readonly Thing[], at: Minute, day: Day, shock: Shock): boolean {
    const [call] = things;
    if (call?.place !== "online" || !COMES.test(news.said)) return false;
    const others = this.#people.all.filter(({ key, role }) => role === "desk" && call.with.includes(key));
    if (!others.length) return false;
    shock.add.push(this.#letIn(others, at, minuteIn(news.until), day));
    return true;
  }
  /** Without a car you get to nothing that is away from home, whatever the reader wrote down. Only when they name a thing it is about that one. */
  #wayLost(news: ToldNews, things: readonly Thing[], day: Day): Thing[] {
    const who = this.#who(news.who ?? "you")?.key,
      from = minuteIn(news.from) ?? 0,
      until = minuteIn(news.until) ?? tillIn(news.said) ?? FAR,
      // Without a train nobody gets to the airport.
      isNeeded = (one: Thing) => !isRide(one) || (one.place === "airport" && NO_TRAINS.test(news.said));
    const named = things.filter(({ title }) =>
      title.split(/\s+/).some((word) => !SMALL.test(word) && isIn(news.said, word)),
    );
    // The baker's van is for the cake. The rest of the day may well be on foot.
    // "Teo has to be at school but my car is at the shop": they name one, and the reader knows of all of them.
    const isWhole = things.length > named.length && named.every((one) => things.includes(one));
    const all = named.length
      ? isWhole && !FOR_WORK.test(news.said) && CAR.test(news.said)
        ? things
        : named
      : things.length && FOR_WORK.test(news.said)
        ? things
        : day.things.filter((one) => one.doer === who && one.start < until && isNeeded(one));
    const left = all.filter(
      ({ title, place, where, start, end, state }) =>
        state === "on" &&
        place !== "online" &&
        where !== HOME &&
        end > Math.max(this.#now, from) &&
        start < until &&
        !(FETCH.test(title) && CAR.test(title)) &&
        // Out of the clamps, out of the oven: that is no way to go.
        !/^take\b.*\bout of\b/i.test(title),
    );
    // The bus that just drove past was the one to the lecture. There is another one long before the evening.
    return MISSED_IT.test(news.said) ? left.sort((a, b) => a.start - b.start).slice(0, 1) : left;
  }

  /** From when, as far as they said. */
  /** They name the hour it ends, or say that the end stays where it was. */
  #saysEnd = (said: string, end: Minute): boolean =>
    STILL_ENDS.test(said) || new Words(said).hours().has(end % HALF_DAY);
  #from = (news: ToldNews): Minute =>
    minuteIn(news.from) ??
    (/\b(?:tonight|evening)\b/i.test(news.said) ? Math.max(this.#now, EVENING) : this.#now);
  /** They have to be there at ten, and it is you who takes them. */
  #takeThem(others: readonly Person[], news: ToldNews, at: Minute, day: Day): Thing {
    const goal = news.where!.trim().replace(/^(?:the|a|an) /i, ""),
      isName = /^\p{Lu}/u.test(goal) && this.#text.includes(goal);
    const title = `Take ${list(others.map(({ name }) => inside(name)))} to ${isName ? "" : "the "}${isName ? goal : goal.toLowerCase()}`;
    return {
      ...{ key: keyOf(title, day.things), title, place: news.place ?? "other", where: upper(goal) },
      ...{ start: Math.max(at - SOME_TIME, 0), end: at, doer: "you", with: others.map(({ key }) => key) },
      ...{ firm: this.#firm(), weight: 3, light: false, state: "on", stuck: null },
    };
  }
  /** "Between two and four" is all of that time. Otherwise it takes about an hour. */
  #letIn(others: readonly Person[], start: Minute, until: Minute | null, day: Day): Thing {
    const end = until === null ? start + HOUR : ends(start, until);
    const title = `Let ${list(others.map(({ name }) => inside(name)))} in`;
    return {
      ...{ key: keyOf(title, day.things), title, place: "home", where: HOME, start, end },
      ...{
        doer: "you",
        with: others.map(({ key }) => key),
        weight: 2,
        light: true,
        state: "on",
        stuck: null,
      },
      firm: ["time", "place"],
    };
  }
  #fetch(child: Person, start: Minute, minutes: Minute, day: Day): Thing {
    const title = `Pick up ${inside(child.name)}`;
    return {
      ...{ key: keyOf(title, day.things), title, place: "school", where: `${upper(child.name)}'s school` },
      ...{ start, end: start + minutes, doer: "you", with: [child.key], weight: 3, light: false },
      ...{ firm: ["time", "place", "today"], state: "on", stuck: null },
    };
  }

  /** How long somebody needs you is what the rest of the day hangs on. */
  #askHowLong(thing: Thing, day: Day) {
    const last = Math.max(thing.end + HOUR, ...day.things.map(({ end }) => end));
    const until = [thing.start + HOUR, thing.start + 3 * HOUR, last]
      .map((at) => Math.min(Math.ceil(at / QUARTER) * QUARTER, DAY))
      .filter((at, i, all) => at > thing.start && all.indexOf(at) === i && at <= Math.max(last, all[0]!));
    if (until.length < 2) return;
    this.#questions.push({
      key: `how-long-${thing.key}`,
      kind: "howLong",
      about: thing.title,
      thing: thing.key,
      says: `Until when do you have to ${thing.title.charAt(0).toLowerCase()}${thing.title.slice(1)}?`,
      answers: until.map((end) => ({
        says: end === last ? "The rest of the day" : `Until ${clock(end)}`,
        does: {
          shock: { ...nothing(""), move: [{ thing: thing.key, start: thing.start, end }] },
          loosen: null,
        },
      })),
    });
  }
}

/** Something nobody moves is in the way, and they did not say themselves that it can't move. That is worth asking once. */
export function canItMove(day: Day, said: string): Question | null {
  if (CANT_MOVE.test(said)) return null;
  const inTheWay = new Set(problems(day).flatMap(({ things }) => things));
  const thing = day.things.find(
    (one) =>
      inTheWay.has(one.key) && !one.sure && nobodyMoves(one.title) && !isFixed(day, loose(one), "time"),
  );
  return thing
    ? {
        key: `can-move-${thing.key}`,
        kind: "canItMove",
        about: thing.title,
        thing: thing.key,
        says: `Can ${nameThing(thing)} move?`,
        answers: [
          { says: "No", does: { shock: null, loosen: null } },
          { says: "Yes", does: { shock: null, loosen: thing.key } },
        ],
      }
    : null;
}
/** The thing when it can move after all. */
export const loose = (thing: Thing): Thing => ({
  ...thing,
  firm: thing.firm.filter((what) => what !== "time" && what !== "today"),
});

/** "They'll let him go some time between 11 and 3": you wait there, and it is never sooner. */
const isAnyMinute = ({ title, said, start, end }: ToldThing) =>
  /^(?:pick up|collect|fetch|meet)\b/i.test(title) &&
  (minuteIn(end) ?? 0) - (minuteIn(start) ?? DAY) >= 90 &&
  /\b(?:some ?time|any ?time|between|(?:won|don)['’]?t (?:say|know) when)\b/i.test(said);
/** "Drop off is 5 to 6" is an hour to choose from. */
const isHandedIn = ({ title, start, end, minutes }: ToldThing) => {
  const lasts = (minuteIn(end) ?? 0) - (minuteIn(start) ?? DAY);
  return (
    !minutes && /^(?:drop|hand|leave|deliver)\b(?! and\b)/i.test(title) && lasts >= 30 && lasts <= 3 * HOUR
  );
};
/** The ferry at 11:55, and "at the pier for half past 11". */
const isThereBefore = ({ start, by }: ToldThing) => {
  const wait = (minuteIn(start) ?? 0) - (minuteIn(by) ?? DAY);
  return wait > 0 && wait <= 2 * HOUR;
};

/** The cake is iced, and then it goes. */
const isBroughtLater = (made: Thing, brought: Thing) =>
  /^(?:ice|bake|make|cook|finish|decorate|wrap|print|write|sew)\b/i.test(made.title) &&
  /^(?:deliver|take|drop|bring|post|send|submit|hand)\b/i.test(brought.title);
/** "Two to four, visiting hours" is an hour with Gran, somewhere in there. */
const isInVisitingHours = ({ title, said }: ToldThing) =>
  /^(?:visit|see|go (?:and |to )?see)\b/i.test(title) && /\bvisiting (?:hours?|times?)\b/i.test(said);
const isSleep = ({ title }: Thing) => /^(?:sleep|nap|get some sleep|go to bed)\b/i.test(title);
const MADE_FOR_IT = /^(?:make|bake|cook|ice|write|print) (.+)$/i;
const FOR_A_PARTY =
    /^(?:wrap|ice|decorate|bake|make|buy|get|pick up)\b.*\b(?:presents?|gifts?|cake|cupcakes|birthday card)\b/i,
  A_PARTY = /\b(?:party|birthday|dinner|wedding|shower|christening|anniversary)\b/i;
/** After the ferry to Mull they are on Mull, until the boat back. The dog is at home, and the door that needs fitting is not. */
function isInThatTown(thing: Thing, others: readonly Thing[]): boolean {
  const rides = others
    .filter((one) => one.state === "on" && one.doer === "you" && isRide(one))
    .sort((a, b) => a.start - b.start);
  const [out] = rides;
  if (!out || thing.place === "online" || /\b(?:back|home|return)\b/i.test(out.title)) return true;
  const isAway = rides.filter(({ start }) => start <= thing.start).length % 2 === 1,
    isOverThere = thing.where !== HOME && isIn(out.title, thing.where);
  return isOverThere ? isAway : !(isAway && thing.where === HOME);
}

export const whenIs = (thing: Pick<Thing, "title">) => `When ${agree(thing, "is")} ${nameThing(thing)}?`;

/** The bus to work is the way to something that is on the day, unless it has a time of its own. */
export const isTheWay = (title: string) =>
  /^(?:bus|walk|drive|cycle|train|tube|taxi|cab|lift|tram) (?:to|home|back)\b/i.test(title);

export const nothing = (says: string): Shock => ({
  says,
  blocks: [],
  add: [],
  move: [],
  stuck: [],
  travel: null,
});
const saysOf = (day: Day) => problems(day).map(({ says }) => says);
/** Where an answer would put things. */
const placedBy = (day: Day, shock: Shock | null): Thing[] =>
  shock
    ? [
        ...shock.add,
        ...shock.move.flatMap(({ thing: key, start, end }) =>
          day.things.filter((one) => one.key === key).map((one) => ({ ...one, start, end })),
        ),
      ]
    : [];
/** Whether a word of a title is in what they said. Short words say nothing. */
const isIn = (said: string, word: string) =>
  word.length > 3 && new RegExp(`(?<![\\p{L}\\p{N}])${literal(word)}(?![\\p{L}\\p{N}])`, "iu").test(said);
const sentence = (said: string) => {
  const text = upper(
    said
      .trim()
      .replace(/\s*[—–]\s*/g, ", ")
      // The reader writes 14:00, and nobody here says that.
      .replace(/\b(?:1[3-9]|2[0-3]):[0-5]\d\b/g, (time) => clock(minuteIn(time)!)),
  );
  return !text || /[.!?]$/.test(text) ? text : `${text}.`;
};
const isCalled = ({ name }: Person, low: string) => {
  const bare = (one: string) => one.toLowerCase().replace(/^(?:my|your|our|the) /, "");
  return bare(name) === bare(low);
};
/** "7 to 7" ends the next morning, and "10 to 2" ends at two in the afternoon. */
const nextTurn = (start: Minute, end: Minute) =>
  start < HALF_DAY && end + HALF_DAY > start && end < HALF_DAY ? HALF_DAY : DAY;
const ends = (start: Minute, until: Minute | null) =>
  until === null ? Math.max(DAY, start + HOUR) : until > start ? until : until + nextTurn(start, until);
/** From when you leave to when you are back, for whoever stays at home. */
function whileYouAreOut(day: Day, from: Minute) {
  const out = day.things.filter(
    (t) => t.doer === "you" && t.state === "on" && t.where !== HOME && t.end > from,
  );
  return out.length
    ? { start: Math.max(from, Math.min(...out.map((t) => t.start))), end: Math.max(...out.map((t) => t.end)) }
    : null;
}
