import { isFixed } from "../fixed.ts";
import { kindOf } from "../kinds.ts";
import { problems } from "../problems.ts";
import { fitted, fromHome } from "../read/fit.ts";
import type { Row } from "../read/fit.ts";
import { People } from "../read/people.ts";
import { keyOf, standsOut } from "../read/read.ts";
import { deskOf, firmOf, kindSaid, placeOf, WHERE } from "../read/things.ts";
import { HOME } from "../types.ts";
import type { Block, Day, Minute, Person, Shock, Thing } from "../types.ts";
import { clock, inside, list, nameThing, upper } from "../words.ts";
import { firmly, nobodyMoves } from "./nobody-moves.ts";
import { ANSWERS, minuteIn, QUESTIONS } from "./told.ts";
import type { Question, Told, ToldNews, ToldPerson, ToldThing } from "./told.ts";

/** What an answer comes to, in the shape in which everything joins a day. */
export type Account = {
  people: Person[];
  things: Thing[];
  busy: { who: string; blocks: Block[] }[];
  travel: Minute | null;
  shock: Shock | null;
  questions: Question[];
};

const DAY = 24 * 60,
  HALF_DAY = 12 * 60,
  HOUR = 60,
  QUARTER = 15,
  /** Somebody needs you, and nobody can say how long. */
  A_WHILE = 2 * HOUR,
  SOME_TIME = 45,
  FAR = 24 * HOUR,
  /** The evening before, the day begins at six. */
  MORNING = 6 * HOUR;

/** Makes a day of what a reader wrote down. Whatever everybody knows about a thing comes from the rules, as for any typed day. */
export function account(before: Day, text: string, told: Told): Account {
  return new Accountant(before, text).all(told);
}

class Accountant {
  readonly #before: Day;
  readonly #now: Minute;
  readonly #people: People;
  /** Who is who, by the name the reader used. */
  readonly #known = new Map<string, Person>();
  readonly #questions: Question[] = [];
  /** The key a thing has on the day, by the key the reader gave it. */
  readonly #keys = new Map<string, string>();
  /** Let you down, and was never more than a name. Nobody asks them for help now. */
  readonly #gone = new Set<string>();

  constructor(before: Day, text: string) {
    this.#before = before;
    this.#now = before.minute < 0 ? MORNING : before.minute;
    this.#people = new People(before, text);
    for (const { key } of before.things) this.#keys.set(key, key);
  }

  all(told: Told): Account {
    const before = this.#before;
    for (const one of told.people) this.#meet(one);
    const { things, travel } = this.#things(told.things);
    const day = {
      ...before,
      travel,
      people: this.#people.all,
      things: standsOut(before.things, things),
    };
    const busy = this.#busy(told.people, day);
    const shock = this.#shock(told.news, day);
    const asked = told.questions.flatMap((one, i): Question[] => {
      const answers = one.answers.slice(0, ANSWERS).map(({ says, news }) => ({
        says,
        does: { shock: news?.length ? this.#shock(news, day) : null, loosen: null },
      }));
      return answers.length < 2
        ? []
        : [{ key: `unclear-${i}`, kind: "unclear", about: one.about, thing: null, says: one.asks, answers }];
    });
    const isNew = ({ key }: { key: string }) => !before.things.some((one) => one.key === key);
    return {
      people: this.#people.all.filter((one) => !before.people.includes(one) && !this.#gone.has(one.key)),
      things: day.things.filter(isNew),
      busy,
      travel: travel === before.travel ? null : travel,
      shock,
      questions: [...asked, ...this.#questions].slice(0, QUESTIONS),
    };
  }

  /** Whoever goes by this name. "you" is you. Null for nobody at all. */
  #who(name: string | null | undefined, given: Partial<ToldPerson> = {}): Person | null {
    const said = (name ?? "").trim().replace(/['’]s$/, ""),
      low = said.toLowerCase();
    if (!low || /^(?:nobody|no one|none|null)$/.test(low)) return null;
    if (/^(?:you|me|i|myself|yourself)$/.test(low)) return this.#people.you;
    const known = this.#known.get(low) ?? this.#people.all.find((one) => isCalled(one, low));
    if (known) return known;
    const { role = "adult", side = "home" } = given;
    const bare = low.replace(/^(?:my|your|our|the|a|an) /, ""),
      isLower = !/\p{Lu}/u.test(said.replace(/^(?:My|Your|Our|The) /, ""));
    let person =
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
  #meet = (one: ToldPerson) => void this.#who(one.name, one);
  #everybody = (names: readonly string[] | null | undefined) =>
    (names ?? []).flatMap((name) => this.#who(name) ?? []);

  #things(all: readonly ToldThing[]): { things: Thing[]; travel: Minute } {
    const before = this.#before,
      rows: Row[] = [];
    for (const told of all) {
      const row = this.#row(told, [...before.things, ...rows.map(({ thing }) => thing)]);
      if (row) rows.push(row);
    }
    const planned = [...before.things, ...rows.map(({ thing }) => thing)];
    return fitted(
      rows.map((row) => ({ ...row, thing: fromHome(row.thing, planned) })),
      { ...before, people: this.#people.all },
      keyOf,
    );
  }

  #row(told: ToldThing, others: readonly Thing[]): Row | null {
    const title = upper(told.title.trim()),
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
    const isFirm = told.fixed === true || nobodyMoves(title);
    const minutes = kind?.minutes ?? SOME_TIME;
    const key = keyOf(title, others);
    this.#keys.set(told.key, key);
    const thing: Thing = {
      key,
      title,
      place,
      where,
      start: 0,
      end: 0,
      doer: doer?.key ?? null,
      with: others_.map((one) => one.key),
      weight: isFirm ? 3 : (kind?.weight ?? (child ? 2 : 1)),
      firm: isFirm ? firmly(firmOf(title, place, others_), others_) : firmOf(title, place, others_),
      light: kind?.light ?? false,
      state: "on",
      stuck: null,
    };
    const start = minuteIn(told.start),
      by = minuteIn(told.by) ?? (start === null ? minuteIn(told.end) : null);
    if (start !== null) {
      const end = minuteIn(told.end);
      return {
        thing: {
          ...thing,
          start,
          end: end === null ? start + minutes : end > start ? end : end + nextTurn(start, end),
        },
        guessed: { start: false, end: end === null },
      };
    }
    if (by !== null)
      return {
        thing: { ...thing, start: Math.max(by - minutes, 0), end: by },
        guessed: { start: true, end: false },
      };
    this.#askWhen(thing, minutes, others);
    return null;
  }

  #place(told: Pick<ToldThing, "place" | "where">, title: string, child: Person | undefined) {
    const { place } = told,
      known = placeOf(title, child, undefined);
    if (place === "home") return { place, where: HOME };
    if (place === "online") return { place, where: "Online" };
    const said = told.where?.trim();
    const where =
      said && said.toLowerCase() !== place ? upper(said) : known.place === place ? known.where : WHERE[place];
    return { place, where };
  }

  /** Nobody said when. Three times at which people do such a thing and nothing else is on. */
  #askWhen(thing: Thing, minutes: number, others: readonly Thing[]) {
    const [from, to] = kindOf(thing.title)?.hours ?? [9 * HOUR, 19 * HOUR];
    const free: Minute[] = [];
    for (let at = Math.max(from, Math.ceil(this.#now / HOUR) * HOUR); at <= to; at += 30)
      if (others.every((one) => one.end <= at || one.start >= at + minutes)) free.push(at);
    const times = [free[0], free[Math.floor(free.length / 2)], free.at(-1)].filter(
      (at, i, all): at is Minute => at !== undefined && all.indexOf(at) === i,
    );
    if (times.length < 2) return;
    this.#questions.push({
      key: `when-${thing.key}`,
      kind: "when",
      about: thing.title,
      thing: null,
      says: `When is ${nameThing(thing)}?`,
      answers: times.map((at) => ({
        says: clock(at),
        does: {
          shock: { ...nothing(""), add: [{ ...thing, start: at, end: at + minutes }] },
          loosen: null,
        },
      })),
    });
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
    for (const one of news) this.#hear(one, day, shock);
    const isEmpty =
      !shock.blocks.length &&
      !shock.add.length &&
      !shock.move.length &&
      !shock.stuck.length &&
      shock.travel === null;
    return isEmpty ? null : shock;
  }

  #hear(news: ToldNews, day: Day, shock: Shock) {
    const why = sentence(news.why),
      from = minuteIn(news.from),
      until = minuteIn(news.until);
    const things = (news.things ?? []).flatMap((key) =>
      day.things.filter((one) => one.key === this.#keys.get(key)),
    );
    switch (news.what) {
      case "cannot": {
        const who = this.#who(news.who ?? "you");
        // A carer who is off sick is not on your day. What is missing without them is.
        const isIn =
          who?.role === "you" ||
          this.#before.people.some(({ key }) => key === who?.key) ||
          day.things.some((t) => t.doer === who?.key || t.with.includes(who?.key ?? ""));
        if (who && !isIn) this.#gone.add(who.key);
        // A carer who is off sick is not on your day. What is missing without them is.
        if (!who || who.role === "desk" || !isIn) return;
        const begins = from ?? this.#now;
        shock.blocks.push({
          key: `cannot-${shock.blocks.length + 1}`,
          who: who.key,
          from: begins,
          until: ends(begins, until),
          where: news.place === "home" ? HOME : (news.where ?? null),
          why,
        });
        return;
      }
      case "needed":
      case "minding":
        return this.#beThere(news, day, shock);
      case "newTime":
        for (const { key, start, end } of things) {
          const begins = from ?? start;
          shock.move.push({
            thing: key,
            start: begins,
            end: until === null ? (from === null ? end : begins + end - start) : ends(begins, until),
          });
        }
        return;
      case "off":
        shock.stuck.push(...things.map(({ key }) => ({ thing: key, why })));
        return;
      case "noRide": {
        // Whoever comes to you, and whatever is on a screen, needs no car.
        const away = things.filter(({ place, where }) => place !== "online" && where !== HOME);
        shock.stuck.push(...away.map(({ key }) => ({ thing: key, why })));
        shock.rides = [...(shock.rides ?? []), ...away.map(({ key }) => key)];
        return;
      }
      case "slower":
        if (news.minutes) shock.travel = Math.min(news.minutes, FAR);
    }
  }

  /** Somebody needs you, or somebody has to be with the children. Either way it is on your day now, and somebody has to do it. */
  #beThere(news: ToldNews, day: Day, shock: Shock) {
    const isMinding = news.what === "minding",
      who = this.#who(news.who ?? "you") ?? this.#people.you,
      // The one who needs somebody, and not whoever let you down.
      others = this.#everybody(news.with).filter((one) => one !== who);
    const names = list(others.map(({ name }) => inside(name))) || "them";
    const from = minuteIn(news.from) ?? this.#now;
    const missing = isMinding ? whileYouAreOut(day, from) : null;
    const start = news.from ? from : (missing?.start ?? from),
      until = minuteIn(news.until);
    const end = until === null ? (missing?.end ?? start + A_WHILE) : ends(start, until);
    const title = isMinding
      ? `Look after ${names}`
      : others.length
        ? `Be with ${names}`
        : upper(news.where ?? "Be there");
    const { place, where } = isMinding
      ? { place: "home" as const, where: HOME }
      : this.#place(
          { place: news.place ?? "other", where: news.where ?? `${upper(names)}'s` },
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
      with: others.map(({ key }) => key),
      weight: 3,
      firm: isMinding ? ["time", "place", "today"] : ["time", "place", "today"],
      light: isMinding,
      state: "on",
      stuck: null,
    };
    shock.add.push(thing);
    if (until === null && !this.#questions.some(({ kind }) => kind === "howLong"))
      this.#askHowLong(thing, day);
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
  if (
    /\b(?:can(?:no|['’])?t|cannot|not|neither|nor) (?:be )?(?:mov|miss|chang|reschedul)|\bneither\b/i.test(
      said,
    )
  )
    return null;
  const inTheWay = new Set(problems(day).flatMap(({ things }) => things));
  const thing = day.things.find(
    (one) => inTheWay.has(one.key) && nobodyMoves(one.title) && !isFixed(day, loose(one), "time"),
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

export const nothing = (says: string): Shock => ({
  says,
  blocks: [],
  add: [],
  move: [],
  stuck: [],
  travel: null,
});
const sentence = (said: string) => {
  const text = upper(said.trim().replace(/\s*[—–]\s*/g, ", "));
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
