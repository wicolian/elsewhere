// What every sensible person knows, and no list of rules ever will: a neighbour opens the door to the gas man and does not
// do your night shift, a funeral does not wait until Thursday, and nobody needs a car for the pool around the corner. Somebody
// who has read the whole day is asked once, and only for that. The hours stay what they are, and nobody is made up.
import { missing } from "../gear.ts";
import { literal } from "../literal.ts";
import { isFetched } from "../read/collect.ts";
import { HOME } from "../types.ts";
import type { Block, Firm, Minute, Person, Shock, Thing } from "../types.ts";
import { sharesAWord } from "./amiss.ts";
import { missedIn } from "./settle.ts";
import { minuteIn, written } from "./told.ts";
import type { Told, ToldThing } from "./told.ts";
import { Words } from "./words.ts";
import { clock } from "../words.ts";

/** "no" is never, "hard" when nothing else helps, "yes" any time. */
export const MAY = ["yes", "hard", "no"] as const;
export type SensedThing = {
  /** Which one, counted from 1 in the list they were shown. */
  n: number;
  /** Names of whoever could really do it instead. */
  can: string[];
  wait: (typeof MAY)[number];
  move: (typeof MAY)[number];
  minutes: number;
  /** What went wrong makes it impossible at its hour. */
  hit: boolean;
  /** The hours in which it can't be done, "9:00". */
  offFrom?: string | null;
  offUntil?: string | null;
  /** Its hours only say when it is possible. */
  window?: boolean | null;
  /** What it happens inside of. */
  partOf?: number | null;
  /** What it is only the way to. */
  bringsTo?: number | null;
  /** The town it is in, when the day has two of them. */
  town?: string | null;
  /** Who offered to drive them there. */
  lifts?: string[] | null;
  /** There is nothing to do here. */
  none?: boolean | null;
  /** When it really is, where the list has it wrong. */
  start?: string | null;
  end?: string | null;
};
export type Sensed = {
  things: SensedThing[];
  /** Minutes from one of the two towns to the other. */
  apart?: number | null;
  /** Names of whoever can do nothing for anybody today. */
  out: string[];
  /** Which of the questions only they can answer, counted from 1. */
  worth: number[];
  /** What they have to do and the list does not have. */
  missing: (Pick<ToldThing, "said" | "title" | "place" | "start" | "end"> &
    Pick<SensedThing, "can" | "town">)[];
};
/** The part of a reading that this is about. */
type Read = {
  people: Person[];
  things: Thing[];
  shock: Shock | null;
  unsure?: string[];
  questions?: { says: string }[];
  busy?: { who: string; blocks: Block[] }[];
};
const askedIn = ({ unsure = [], questions = [] }: Read): string[] => [
  ...unsure,
  ...questions.map(({ says }) => says),
];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const allOf = ({ things, shock }: Read): Thing[] => [...things, ...(shock?.add ?? [])];
/** They gave a beginning and nothing else, so how long it takes was our guess. */
const isOpenEnded = (told: Told, { start, title, due }: Thing) =>
  !due &&
  told.things.some(
    (one) =>
      !one.end && !one.by && !one.minutes && minuteIn(one.start) === start && sharesAWord(one.title, title),
  ) &&
  !told.news.some(
    ({ things, until, minutes }) =>
      (until || minutes) && things?.some((name) => same(name, title) || sharesAWord(name, title)),
  );
/** They only said by when. */
const isOnlyDue = (told: Told, { title, due }: Thing) =>
  told.things.some(
    ({ title: other, start, minutes, by }) =>
      !start && !minutes && minuteIn(by) === due?.by && sharesAWord(other, title),
  );
/** Where everything is after what went wrong. */
const movedIn = ({ shock }: Read) => {
  const moves = new Map(shock?.move.map((one) => [one.thing, one]));
  return (one: Thing): Thing => {
    const to = moves.get(one.key);
    return to ? { ...one, start: to.start, end: to.end } : one;
  };
};
/** Everything on the day in its order, at the hour it has now. */
const listed = (read: Read): Thing[] =>
  allOf(read)
    .map(movedIn(read))
    .toSorted((a, b) => a.start - b.start);

/** What somebody has to read before they can tell what makes sense. The numbers in it stand for `listed`. */
export function tellRead(read: Read, told: Told, text: string): string {
  const nameOf = (key: string | null) =>
    key === "you" ? "you" : (read.people.find((one) => one.key === key)?.name ?? "nobody");
  const { stuck = [], gone = [], blocks = [] } = read.shock ?? {},
    broken = new Set([...stuck.map(({ thing }) => thing), ...gone]),
    before = new Map(allOf(read).map((one) => [one.key, one]));
  const rows = listed(read).map((one, i) =>
    [
      `${i + 1}. ${JSON.stringify(one.title)}`,
      one.due
        ? `any time until ${written(one.due.by)}`
        : isOpenEnded(told, before.get(one.key) ?? one)
          ? `from ${written(one.start)}, they did not say how long`
          : `${written(one.start)} to ${written(one.end)}`,
      `done by ${nameOf(one.doer)}`,
      ...(one.with.length ? [`with ${one.with.map(nameOf).join(" and ")}`] : []),
      `at ${JSON.stringify(one.where)}`,
      ...(broken.has(one.key) ? ["the machine thinks it can't happen like this"] : []),
    ].join(", "),
  );
  const asks = askedIn(read);
  const people = read.people
    .filter(({ role }) => role !== "you")
    .map(({ key, name, role }) =>
      isAwayAllDay(blocks, key)
        ? `${name} (${role}, the machine thinks they are out today)`
        : `${name} (${role})`,
    );
  return [
    `They wrote:\n${JSON.stringify(text)}`,
    `The list:\n${rows.join("\n")}`,
    `People: ${people.join(", ") || "nobody else"}`,
    ...(asks.length
      ? [`The machine would say:\n${asks.map((says, i) => `${i + 1}. ${JSON.stringify(says)}`).join("\n")}`]
      : []),
  ].join("\n\n");
}

const HOUR = 60,
  ALL_DAY = 8 * HOUR,
  SHORTEST = 5,
  LONGEST = 10 * HOUR,
  HALF_DAY = 12 * HOUR,
  A_WHILE = 30,
  A_MOMENT = 15,
  MORNING = 6 * HOUR;
const isAllDay = ({ from, until, where, about }: Block) =>
  where === null && about === undefined && until - from >= ALL_DAY;
const isAboutAThing = ({ why }: Block) =>
  /^(?:your|the|my) (?:\p{L}+ )?(?:laptop|computer|phone|tablet|car|van|bike|charger|boiler|oven)\b/iu.test(
    why,
  );
const isAwayAllDay = (blocks: readonly Block[], who: string) =>
  blocks.some((one) => one.who === who && isAllDay(one));
const isLength = (minutes: number) => minutes >= SHORTEST && minutes <= LONGEST;
const evenly = (minutes: number) => Math.round(minutes / 5) * 5;

/** The words again, with what was left out of them. Null when nothing was. An hour that nobody wrote brings nothing on the day. */
export function withMissing(read: Read, told: Told, sensed: Sensed, text: string): Told | null {
  const more = leftOut(read, told, sensed, text);
  if (!more.length) return null;
  // They did name the burial, and only its hour was not on the clock: "straight after the service".
  const found = new Map(more.flatMap((one) => (one.was ? [[one.was, one] as const] : [])));
  return {
    ...told,
    things: [
      ...told.things.map((one) => {
        const at = found.get(one);
        return at ? { ...one, start: at.start } : one;
      }),
      ...more
        .filter(({ was }) => !was)
        .map(({ said, title, place, start, end }, i) => ({
          key: `missing-${i}`,
          ...{ said, title, place, start, end },
        })),
    ],
  };
}
const MOST_MISSING = 3;
type LeftOut = Sensed["missing"][number] & { was: ToldThing | undefined };
function leftOut(read: Read, told: Told, { missing: left }: Sensed, text: string): LeftOut[] {
  const words = new Words(text),
    hours = words.hours(),
    all = listed(read);
  return left
    .map((one) => ({
      ...one,
      title: one.title.replace(SAYS_OPEN, "") || one.title,
      was: told.things.find(
        ({ title, start, end, by }) =>
          (!start || minuteIn(start) === minuteIn(one.start)) && !end && !by && sharesAWord(title, one.title),
      ),
    }))
    .filter(({ said, title, start, was }) => {
      const at = minuteIn(start);
      return (
        at !== null &&
        hours.has(at % HALF_DAY) &&
        title.trim() &&
        words.has(said) &&
        !all.some(
          (one) =>
            (one.start === at || one.end === at) &&
            ((one.start === at && !was) || sharesAWord(title, one.title)),
        )
      );
    })
    .slice(0, MOST_MISSING);
}
const A_JOURNEY = /\b(?:trains?|flights?|eurostar|ferry|coach|fly|drive|journey)\b/i;
/** "When he opens at ten" is from when it can be done, and not an hour that he set. */
const WHEN_OPEN = /\b(?:when|once|as soon as|after) .*\bopens?\b|\bopens? (?:only )?(?:at|from)\b/i,
  SAYS_OPEN = /,? (?:when|once|as soon as|after) (?:he|she|they|it|the [\p{L} ]+) opens?\b.*$/iu;
const COLLECTS = "(?:collects?|picks? up|fetch(?:es)?|comes? (?:for|to (?:collect|pick|fetch|get)))\\b";
export function sensibly<Of extends Read>(
  given: Of,
  told: Told,
  sensed: Sensed,
  { text, travel, now = 0, first = given }: { text: string; travel: Minute; now?: Minute; first?: Read },
): Of {
  const keys = new Set(allOf(given).map(({ key }) => key)),
    list = listed(first).map(({ key }) => key),
    keyOf = (n: number | null | undefined) => list[(n ?? 0) - 1],
    about = new Map(
      sensed.things.flatMap((one) => {
        const key = keyOf(one.n);
        return key !== undefined && keys.has(key) ? [[key, one] as const] : [];
      }),
    );
  const asked = askedIn(first),
    isWorth = (says: string) =>
      (!asked.includes(says) || sensed.worth.some((n) => asked[n - 1] === says)) &&
      !isOnTheDay(listed(given), missedIn(says)),
    read: Of = {
      ...righted(given, about, text),
      ...(given.unsure ? { unsure: given.unsure.filter(isWorth) } : {}),
      ...(given.questions ? { questions: given.questions.filter(({ says }) => isWorth(says)) } : {}),
    },
    all = allOf(read);
  const isOut = ({ name }: Person) => sensed.out.some((one) => same(one, name));
  const isAble = (one: Person, can: readonly string[]) =>
    !isOut(one) && can.some((name) => same(name, one.name));
  const helpers = read.people.filter(({ role }) => role === "adult"),
    named = helpers.filter(
      (one) =>
        sensed.things.some(({ can }) => isAble(one, can)) ||
        sensed.missing.some(({ can }) => isAble(one, can)),
    );
  // "The van is cancelled", and nobody knew what that changes. Whoever looked over the day knows that it is the van.
  const ride = all.find(
      ({ key, title }) =>
        about.get(key)?.hit &&
        RIDE.test(title) &&
        CANCELLED.test(text) &&
        (read.shock?.stuck ?? []).every(({ thing }) => read.shock!.rides?.includes(thing)) &&
        !read.shock?.gone?.length,
    ),
    isRide = (says: string) => !!ride && CANCELLED.test(says);
  const shock: Shock | null =
    ride && !read.shock
      ? { says: text.trim(), blocks: [], add: [], move: [], stuck: [], travel: null }
      : read.shock;
  if (ride) {
    if (read.questions) read.questions = read.questions.filter(({ says }) => !isRide(says));
    if (read.unsure) read.unsure = read.unsure.filter((says) => !isRide(says));
  }
  const whyOf = (thing: string) =>
    shock?.stuck.find((one) => one.thing === thing)?.why ??
    (thing === ride?.key ? "Your ride there was cancelled" : undefined);

  // "He collects it at noon" is by when it has to be ready, and he can be asked for more time.
  const waits = new Map(
    all.flatMap((one) => {
      const who = read.people.find(
          ({ role, name }) =>
            role !== "you" && new RegExp(`^${literal(name)} ${COLLECTS}`, "i").test(one.title),
        ),
        what =
          who &&
          all.find(
            ({ key, due, where }) =>
              key !== one.key && due && !due.begins && !due.to && due.by === one.start && where === one.where,
          );
      return who && what ? [[what.key, { who: who.key, by: one.key }] as const] : [];
    }),
  );
  // The van to the interview is no stop of its own. When it is cancelled, it is the interview that nobody gets to.
  const lost = new Map(
    all.flatMap(({ key }) => {
      const to =
          keyOf(about.get(key)?.bringsTo) ??
          (key === ride?.key
            ? all.find(({ start }) => start >= ride.end && start <= ride.end + RIGHT_AFTER)?.key
            : undefined),
        why = whyOf(key);
      return to && why && to !== key && keys.has(to) ? [[key, { thing: to, why }] as const] : [];
    }),
  );
  /** "Mrs Halina opens the door for the gas inspector" is no stop of its own. It says who could be there for yours. */
  const standsIn = new Map(
    all.flatMap((one) => {
      const yours =
        one.doer !== null &&
        one.doer !== "you" &&
        read.people.some(({ key, name }) => key === one.doer && isNamed(name, one.title)) &&
        all.find(
          (other) =>
            other.doer === "you" &&
            other.start === one.start &&
            same(other.where, one.where) &&
            sharesAWord(other.title, one.title),
        );
      return yours ? [[one.key, { who: one.doer!, thing: yours.key }] as const] : [];
    }),
  );
  const isGone = (one: Thing) =>
      standsIn.has(one.key) ||
      isOnlyTheEnd(all, one) ||
      isOnlyBeingThere(all, one) ||
      [...waits.values()].some(({ by }) => by === one.key) ||
      lost.has(one.key) ||
      isTwice(all, one) ||
      (about.get(one.key)?.none === true && isNothing(all, one)),
    gone = new Set(all.filter(isGone).map(({ key }) => key));

  /** You are in your shop without any power as well. It is the soldering that has to wait. */
  const staysOpen = (key: string, why: string) =>
    /\b(?:electric\w*|power|water|internet|wi-?fi)\b/i.test(why) &&
    all.some(
      (one) => one.key === key && one.place === "work" && one.doer === "you" && AT_WORK.test(one.title),
    );

  // "No power from nine to one": after one it can be done, and nobody has to find another day for it.
  const hours = new Words(text).hours();
  const offs = new Map(
    (shock?.stuck ?? []).flatMap(({ thing, why }) => {
      const { hit, offFrom, offUntil } = about.get(thing) ?? {},
        from = minuteIn(offFrom),
        until = minuteIn(offUntil);
      return hit &&
        from !== null &&
        until !== null &&
        from < until &&
        !staysOpen(thing, why) &&
        [from, until].every((at) => hours.has(at % HALF_DAY)) &&
        !shock!.rides?.includes(thing) &&
        missing({ stuck: why, state: "on" }) === null
        ? [[thing, { from, until, why }] as const]
        : [];
    }),
  );
  const nowAt = movedIn(read);
  const towns = new Set(sensed.things.flatMap(({ town }) => town?.toLowerCase() ?? []));
  const added = leftOut(first, told, sensed, text);
  const senseOf = (one: Thing) => about.get(one.key) ?? senseOfAdded(one, list, added);
  const farOf = (one: Thing): Thing["far"] => {
    const { title, place } = one;
    // A train is in neither of them. It is the way.
    if (place === "station" || place === "airport" || A_JOURNEY.test(title)) return undefined;
    const sense = senseOf(one),
      // "Straight after the service" is where the service is.
      before =
        sense?.n === 0 && !sense.town
          ? all
              .filter(({ key, start }) => start < one.start && about.get(key)?.town)
              .toSorted((a, b) => b.start - a.start)[0]
          : undefined,
      town = sense?.town ?? about.get(before?.key ?? "")?.town,
      minutes = sensed.apart ?? 0;
    return town && towns.size > 1 && minutes > travel && minutes <= LONGEST ? { town, minutes } : undefined;
  };
  const liftsTo = (key: string) => {
    const ways = [key, ...[...lost].flatMap(([way, { thing }]) => (thing === key ? [way] : []))];
    return helpers
      .filter((who) => ways.some((way) => isAble(who, about.get(way)?.lifts ?? [])))
      .map((who) => who.key);
  };
  // The exam in the middle of the shift is on the day as well, so the two of them say it.
  const isClash = (off: { from: Minute; until: Minute } | undefined, one: Thing) =>
    all
      .map(nowAt)
      .some(
        ({ key, start, end, doer }) =>
          key !== one.key && doer === one.doer && start === off?.from && end === off.until,
      );
  /** Its hour is not the one they planned around: it was put there by what went wrong, or it only says from when. */
  /** "Look after Bo at home" has Bo in it, also when nobody wrote him down. */
  const minded = ({ title, with: along, doer }: Thing): string[] =>
    MINDS.test(title)
      ? [
          ...new Set([
            ...along,
            ...read.people.flatMap(({ key, role, name }) =>
              role === "child" && key !== doer && isNamed(name, title) ? [key] : [],
            ),
          ]),
        ]
      : along;
  const sideOf = (who: string) => read.people.find(({ key }) => key === who)?.side;
  const isElsewhen = ({ key, start, end }: Thing) =>
    // Nobody waits for a quarter of an hour.
    (!!about.get(key)?.window && end - start >= 60) || !!shock?.move.some(({ thing }) => thing === key);
  /** They planned around it, so it was over by then. Where that leaves next to nothing of it, they never saw that the two clash. */
  const lengthOf = (one: Thing, lasts: number): Minute => {
    const others = all.filter(
        (other) =>
          farOf(other)?.town === farOf(one)?.town &&
          !isElsewhen(other) &&
          keyOf(about.get(other.key)?.partOf) !== one.key,
      ),
      left = nextAfter(others, one, travel) - one.start;
    return left >= lasts / 2 ? Math.min(lasts, left) : Math.min(lasts, one.end - one.start);
  };
  const better = (one: Thing): Thing => {
    const sense: (SensedThing & { opens?: boolean }) | undefined = senseOf(one);
    if (!sense) return one;
    const others = helpers.filter(({ key }) => key !== one.doer),
      offered = [...standsIn.values()].flatMap(({ who, thing }) => (thing === one.key ? [who] : [])),
      // Whoever could fetch him could stay with him as well.
      fetches = MINDS.test(one.title)
        ? all.flatMap((other) =>
            isFetched(other.title) && other.with.some((who) => minded(one).includes(who))
              ? (senseOf(other)?.can ?? [])
              : [],
          )
        : [],
      can = others
        .filter((who) => isAble(who, [...sense.can, ...fetches]) || offered.includes(who.key))
        .map(({ key }) => key),
      whole = all.find(({ key }) => key === keyOf(sense.partOf) && key !== one.key),
      now = nowAt(one),
      isMoved = now !== one,
      lasts = isLength(sense.minutes) ? evenly(sense.minutes) : null,
      // The plumber comes between one and five. That is his choice, and somebody has to be in for all of it.
      isWindow =
        !!sense.window && one.place !== "home" && !one.due && now.end - now.start >= 2 * (lasts ?? A_WHILE),
      isLater = isFrom(text, now, isMoved),
      off =
        isWindow || sense.opens
          ? {
              from: 0,
              until: now.start,
              why: (isMoved && shock?.says) || `${one.title} is possible from ${clock(now.start)}`,
            }
          : isLater
            ? { from: 0, until: now.start, why: `${one.title} is possible from ${clock(now.start)}` }
            : isClash(offs.get(one.key), one)
              ? undefined
              : (offs.get(one.key) ??
                (OFFICE.test(`${one.title} ${one.where}`) && now.start >= OFFICE_OPENS
                  ? {
                      ...{ from: 0, until: OFFICE_OPENS },
                      why: `Nobody is there before ${clock(OFFICE_OPENS)}`,
                    }
                  : undefined));
    const firm = new Set<Firm>(one.firm),
      // Whoever could bring the cat there could drive you as well. Nobody else is asked for a lift, and least of all the cat.
      lifts = shock?.rides?.includes(one.key)
        ? [...new Set([...liftsTo(one.key), ...can.filter((key) => sideOf(key) === "home")])]
        : liftsTo(one.key),
      isRideLost = !!shock?.rides?.includes(one.key) && !isOtherRide(one.key);
    if (sense.wait === "no") firm.add("today");
    // Whatever only has to be over by then has no hour that anybody could insist on.
    if (isWindow || sense.opens || isLater) firm.delete("time");
    else if (sense.move === "no" && !one.due && !one.ours) firm.add("time");
    return {
      ...one,
      firm: [...firm],
      ...(isWindow
        ? {
            end: one.start + (lasts ?? A_WHILE),
            due: { by: shutsAt(text, now), to: null, shuts: true as const },
          }
        : lasts !== null && isOpenEnded(told, one)
          ? {
              end: isMoved ? one.start + lasts : one.start + lengthOf(one, lasts),
            }
          : lasts !== null && one.due && isOnlyDue(told, one)
            ? { start: one.end - lasts }
            : {}),
      ...(off ? { off } : {}),
      // They shut at four, and that is the latest they can collect it.
      ...(isLater && !one.due && shutsAt(text, now) > now.end
        ? { due: { by: shutsAt(text, now), to: null, shuts: true as const } }
        : {}),
      ...(lifts.length || isRideLost ? { lifts } : {}),
      ...(farOf(one) ? { far: farOf(one)! } : {}),
      // What happens in the middle of something else takes nobody away from it.
      ...(whole && whole.start <= one.start && whole.end >= one.start
        ? { light: true, place: whole.place, where: whole.where }
        : {}),
      can,
      cannot: others.map(({ key }) => key).filter((key) => !can.includes(key)),
    };
  };
  const awaited = (one: Thing): Thing => {
    const wait = waits.get(one.key);
    return wait && one.due
      ? { ...one, due: { ...one.due, to: wait.who }, with: one.with.filter((who) => who !== wait.who) }
      : one;
  };
  const left = (some: Thing[]) =>
      some
        .filter(({ key }) => !gone.has(key))
        .map((one) => onceFetched({ ...better(one), with: minded(one) }, all.map(nowAt), better, travel))
        .map(awaited),
    // The buses are on strike, and it does nothing to anybody? Then the rules were right about it.
    isNoneHit = !!shock?.rides?.length && !sensed.things.some(({ hit }) => hit),
    // One van that they booked is one ride. Whatever comes after that they get to as they had planned.
    isOneRide = all.some(({ key, title }) => lost.has(key) && RIDE.test(title)),
    isOtherRide = (key: string) =>
      isOneRide && !!shock?.rides?.includes(key) && ![...lost.values()].some(({ thing }) => thing === key),
    isStuck = (key: string) =>
      !gone.has(key) &&
      !isOtherRide(key) &&
      !(shock?.rides?.includes(key) && !lost.has(key) && isOnFoot(all, key, text)) &&
      (isNoneHit || about.get(key)?.hit !== false),
    people = read.people.map((one) => {
      const { helps, ...able } = one;
      if (named.includes(one)) return helps === false ? able : one;
      return one.role === "adult" && (isOut(one) || isOnlyOnTheLine(all, one, text))
        ? { ...one, helps: false as const }
        : one;
    }),
    things = inOnePiece(
      inTime(
        // Whoever is on a shift can't walk out of it, and it is somebody else's shop.
        ON_A_SHIFT.test(text)
          ? left(read.things)
          : yourPlace(left(read.things), (one) => isOpenEnded(told, one)),
        (one) => isOnlyDue(told, one),
        travel,
        now,
      ),
      (all) => all.every(({ can }) => can?.length) && all.some(({ key }) => about.get(key)?.hit),
      (key) =>
        !!shock &&
        JSON.stringify({
          ...shock,
          stuck: shock.stuck.filter(({ thing, why }) => !staysOpen(thing, why)),
        }).includes(`"${key}"`),
    );
  // Whoever begins at one can be asked to come sooner. They are no less asked than for any other favour.
  const starts = (one: Person) =>
    new RegExp(
      `\\b${literal(one.name)}\\b (?:only )?(?:starts?|begins?|comes in|is in|clocks in)\\b`,
      "i",
    ).test(text);
  const busy = read.busy?.map(({ who, blocks: all }) => {
    const blocks = who === "you" ? all.filter((one) => !isAboutAThing(one)) : all;
    const one = named.find(({ key }) => key === who);
    return one?.side === "work" && starts(one)
      ? { who, blocks: blocks.filter(({ from }) => from > MORNING) }
      : { who, blocks };
  });
  if (!shock) return { ...read, people, things, ...(busy ? { busy } : {}) };

  const isAwaited = (who: string) =>
    things.some((one) => isFetched(one.title) && one.with.includes(who) && one.firm.includes("today"));
  // It is what they need the laptop for that can't happen, and not all of their day.
  const without = [...shock.blocks, ...(read.busy ?? []).flatMap(({ blocks }) => blocks)]
    .filter((one) => one.who === "you" && isAboutAThing(one))
    .slice(0, 1)
    .flatMap(({ why }) =>
      all.flatMap(({ key }) =>
        about.get(key)?.hit && !whyOf(key) && !gone.has(key) ? [{ thing: key, why }] : [],
      ),
    );

  const lengthIn = (some: Thing[], thing: string) => {
    const one = some.find(({ key }) => key === thing);
    return one ? one.end - one.start : null;
  };
  return {
    ...read,
    people,
    things,
    ...(busy ? { busy } : {}),
    shock: {
      ...shock,
      add: left(shock.add),
      // Somebody who is looked after, and is not ill, is not away.
      blocks: shock.blocks.filter((one) => {
        const who = read.people.find(({ key }) => key === one.who);
        // "Until six" is what they wrote, and it holds.
        const isTold = hours.has(one.until % HALF_DAY);
        // It is the laptop that is at the shop until five, and not you.
        if (who?.role === "you" && isAboutAThing(one)) return false;
        // Bo is ill, and that is why he has to be fetched.
        if (who?.role === "child" && isAwaited(who.key)) return false;
        return !who || who.role === "you" || !isAllDay(one) || isTold || isOut(who);
      }),
      move: shock.move
        .filter(({ thing }) => !gone.has(thing))
        .map((one) => {
          const lasts = lengthIn(things, one.thing);
          return lasts !== null && lasts !== lengthIn(read.things, one.thing)
            ? { ...one, end: one.start + lasts }
            : one;
        }),
      stuck: [
        ...shock.stuck.filter(
          ({ thing, why }) => isStuck(thing) && !offs.has(thing) && !staysOpen(thing, why),
        ),
        ...lost.values(),
        ...without,
      ],
      ...(shock.rides || lost.size
        ? { rides: [...(shock.rides ?? []).filter(isStuck), ...[...lost.values()].map(({ thing }) => thing)] }
        : {}),
      ...(shock.gone ? { gone: shock.gone.filter((key) => !gone.has(key) && isStuck(key)) } : {}),
    },
  };
}

/** "It won't be ready till 11", "he opens at ten": before that nobody can do it, and after it anybody can. */
const isFrom = (text: string, { title, start }: Pick<Thing, "title" | "start">, isMoved: boolean) =>
  text.split(/[.;!?\n](?!\d)/).some(
    (said) =>
      ((NOT_BEFORE.test(said) || OPENS_AT.test(said)) &&
        (isMoved || sharesAWord(said, title)) &&
        new Words(said).hours().has(start % HALF_DAY)) ||
      // "He says five at the earliest" is about the laptop that they collect at five.
      (isFetched(title) &&
        new Words(said)
          .clocks()
          .some(
            ({ to, at }) =>
              at % HALF_DAY === start % HALF_DAY && /^\s*(?:at (?:the )?)?earliest\b/i.test(said.slice(to)),
          )),
  );
const NOT_BEFORE =
    /\b(?:not|never|won['’]?t|isn['’]?t|can['’]?t|only|earliest)\b.*\b(?:ready|done|finished|open)\b|\b(?:ready|done|finished|open)\b.*\bearliest\b/i,
  OPENS_AT = /\b(?:opens?|open|ready) (?:only )?(?:at|from)\b/i;

/** "Look after Bo" has Bo in it, however short a name is. */
const isNamed = (name: string, title: string) =>
  sharesAWord(name, title) || new RegExp(`\\b${literal(name)}\\b`, "i").test(title);
/** The bakery shuts at four, also when lunch at one is all that we had room for. An hour that they gave stays. */
function shutsAt(text: string, { start, end }: Thing): Minute {
  const words = new Words(text);
  if (words.hours().has(end % HALF_DAY)) return end;
  const shuts = words
    .clocks()
    .filter(({ from }) => /\b(?:shuts?|clos(?:es?|ing))\b[^.,;\d]*$/i.test(text.slice(0, from)))
    .map(({ at }) => (at <= start ? at + HALF_DAY : at));
  return new Set(shuts).size === 1 && shuts[0]! > end && shuts[0]! <= DAY_LASTS ? shuts[0]! : end;
}
const DAY_LASTS = 24 * 60;
const OFFICE = /\b(?:bank|post office|town hall|embassy|consulate|registry|council office)\b(?! holiday)/i,
  OFFICE_OPENS = 9 * 60;
const RIDE =
    /^(?:(?:take|get|ride|catch|book|board) (?:the |a |an |my )?)?(?:[\p{L}-]+ ){0,2}(?:van|taxi|cab|uber|minibus|shuttle|lift|ride)\b/iu,
  CANCELLED = /\b(?:cancel\w*|no driver|(?:not|n['’]t|never) (?:coming|come|turn(?:ing)? up))\b/i,
  RIGHT_AFTER = 60;

const MINDS = /^(?:look after|care for|take care of|mind|watch|stay (?:home )?with|be (?:at )?home with)\b/i;
/** Nobody looks after Bo at home while he still waits at the nursery. It begins when he has been fetched and is there. */
function onceFetched(
  one: Thing,
  all: readonly Thing[],
  better: (fetch: Thing) => Thing,
  travel: Minute,
): Thing {
  if (!MINDS.test(one.title)) return one;
  const begins = (fetch: Thing) => fetch.end + (same(fetch.where, one.where) ? 0 : travel);
  const fetch = all.find(
    (other) =>
      other.key !== one.key &&
      isFetched(other.title) &&
      other.with.some((who) => one.with.includes(who)) &&
      other.start < one.end &&
      begins(other) >= one.start,
  );
  if (!fetch) return one;
  const start = begins(better(fetch));
  return { ...one, start, end: Math.max(one.end, start + A_WHILE) };
}

/**
 * "I work nine to three, and somebody has to collect him at a quarter to eleven." Work was planned around it, as if it had to
 * be you. When somebody else can go, that is for them to sort out, and work is one piece again.
 */
function inOnePiece(
  things: Thing[],
  isForOthers: (all: Thing[]) => boolean,
  isSpokenOf: (key: string) => boolean,
): Thing[] {
  const gone = new Set<string>();
  const whole = things.map((one) => {
    if (gone.has(one.key)) return one;
    let { end } = one;
    for (const next of things) {
      if (next.start <= end || !isPartOf(next, one) || isSpokenOf(next.key)) continue;
      const between = things.filter(
        (other) => other.doer === one.doer && other.start >= end && other.end <= next.start,
      );
      if (!between.length || !isForOthers(between)) break;
      gone.add(next.key);
      ({ end } = next);
    }
    return end === one.end ? one : { ...one, end };
  });
  return whole.filter(({ key }) => !gone.has(key));
}
const isPartOf = (next: Thing, one: Thing) =>
  next.key !== one.key &&
  next.key.startsWith(`${one.key}-`) &&
  next.title === one.title &&
  next.doer === one.doer &&
  same(next.where, one.where);

/** "It was supposed to be 2 pm but they moved it to 11 am till 12:30", and there it is, from 11 till 12:30. */
const isOnTheDay = (all: readonly Thing[], said: string | null) => {
  const hours = said === null ? new Set<Minute>() : new Words(said).hours();
  return (
    hours.size >= 2 &&
    all.some(({ start, end }) => hours.has(start % HALF_DAY) && hours.has(end % HALF_DAY)) &&
    MOVED.test(said!)
  );
};
const MOVED = /\b(?:mov(?:ed|d|e)|chang(?:ed|e)|instead|now)\b/i;

/** The train that arrives at one does not leave then. Whatever hour they put instead has to be one that was written. */
function righted<Of extends Read>(read: Of, about: ReadonlyMap<string, SensedThing>, text: string): Of {
  const hours = new Words(text).hours();
  const at = <Row extends { start: Minute; end: Minute }>(key: string, row: Row): Row => {
    const sense = about.get(key),
      start = minuteIn(sense?.start),
      end = minuteIn(sense?.end);
    if (
      (start === null && end === null) ||
      [start, end].some((one) => one !== null && !hours.has(one % HALF_DAY))
    )
      return row;
    const lasts = row.end - row.start,
      from = start ?? end! - lasts,
      until = end ?? from + lasts;
    return from >= 0 && from < until ? { ...row, start: from, end: until } : row;
  };
  const moved = new Set(read.shock?.move.map(({ thing }) => thing)),
    put = (some: Thing[]) =>
      some.map((one) =>
        one.due ? notYet(one, about.get(one.key)) : moved.has(one.key) ? one : at(one.key, one),
      );
  // "It won't be ready till 11" is from when, and not by when.
  const notYet = (one: Thing, sense: SensedThing | undefined): Thing => {
    const { due, ...rest } = one,
      start = due!.by,
      shuts = minuteIn(sense?.end);
    if (due!.begins || !isFrom(text, { title: one.title, start }, false)) return one;
    return {
      ...rest,
      ...{ start, end: start + one.end - one.start },
      ...(shuts !== null && shuts > start && hours.has(shuts % HALF_DAY)
        ? { due: { by: shuts, to: null, shuts: true } }
        : {}),
    };
  };
  return {
    ...read,
    things: sameStreet(put(read.things)),
    shock: read.shock && {
      ...read.shock,
      add: put(read.shock.add),
      move: read.shock.move.map((one) => at(one.thing, one)),
    },
  };
}

/** "Then I must reach the bank before four": how long that takes is our guess, and the way there comes first. */
const inTime = (all: Thing[], isGuessed: (one: Thing) => boolean, travel: Minute, now: Minute): Thing[] =>
  all.map((one) => {
    if (!one.due || one.doer !== "you" || !isGuessed(one)) return one;
    // It is half past nine, and by eleven he has to be fetched. Nobody did that at a quarter to nine.
    if (one.start < now && one.due.by - (one.end - one.start) >= now) {
      const start = Math.min(one.due.by - (one.end - one.start), evenly(now) + travel);
      return { ...one, start, end: start + one.end - one.start };
    }
    if (one.place === "online") return one;
    const there = Math.max(
      ...all
        .filter((it) => it.doer === "you" && it.place !== "online" && it.where !== one.where)
        .filter((it) => it.start < one.start && it.end <= one.start)
        .map(({ end }) => end + travel),
    );
    return there > one.start && one.end - there >= 10 ? { ...one, start: there } : one;
  });

/** The daughter who rings at seven may live anywhere. Only their own words put her at the door. */
const isOnlyOnTheLine = (all: readonly Thing[], { key, name }: Person, text: string) => {
  const theirs = all.filter((one) => one.doer === key || one.with.includes(key)),
    rings = new RegExp(`\\b${literal(name.replace(/^your /i, ""))} (?:rings|calls|phones|skypes)\\b`, "i");
  return (
    theirs.length > 0 &&
    theirs.every(
      ({ place, doer, title }) =>
        place === "online" && (doer === key || /\bvideo\b/i.test(title) || rings.test(text)),
    ) &&
    !new RegExp(
      `\\b${literal(name.replace(/^your /i, ""))}\\b[^.!?\\n]*\\b(?:can|could|might|will|free|offer\\w*|help\\w*|lives?|nearby|round the corner|home|around)\\b`,
      "i",
    ).test(text)
  );
};
/** "My shift at the library, I walk there", and the car won't start. */
const WALKS =
  /\b(?:(?:i|we) (?:can |could |just |always |usually )?walk (?:there|over|it|to)|walking there|on foot|(?:a)?round the corner|next door)\b/i;
const isOnFoot = (all: readonly Thing[], key: string, text: string) => {
  const title = all.find((one) => one.key === key)?.title;
  return !!title && text.split(/[.;!?\n](?!\d)/).some((said) => WALKS.test(said) && sharesAWord(title, said));
};

/** Written down once by whoever read it, and once more by whoever looked it over. */
const isTwice = (all: readonly Thing[], one: Thing) =>
  all.some(
    (other, i) =>
      i < all.indexOf(one) &&
      same(other.title, one.title) &&
      other.start === one.start &&
      other.doer === one.doer,
  );
const ON_A_SHIFT = /\b(?:on (?:an? |my )?|my |a )(?:\p{L}+ )?shift\b|\bmy (?:boss|manager)\b/iu;
/** You are in your own shop from eight, and the repair is one of the things that you do there. */
const yourPlace = (all: Thing[], isGuessed: (one: Thing) => boolean): Thing[] => {
  const isYours = ({ place, doer }: Thing) => place === "work" && doer === "you",
    shop = all.find(
      (one) =>
        isYours(one) &&
        AT_WORK.test(one.title) &&
        isGuessed(one) &&
        all.some((it) => it !== one && isYours(it) && it.start >= one.start && it.end <= one.end),
    );
  return shop
    ? all.map((one) =>
        one === shop
          ? { ...one, light: true }
          : isYours(one) && one.start >= shop.start
            ? {
                ...one,
                where: shop.where,
                // The power goes an hour after you open, and two hours of work do not fit in there.
                ...(one.off && one.off.from - shop.start < one.end - one.start
                  ? { off: { ...one.off, from: 0 } }
                  : {}),
              }
            : one,
      )
    : all;
};
const AT_WORK =
  /^(?:work|be|open|run|mind)\b.*\b(?:shop|store|stall|cafe|salon|studio|workshop|garage|office|market)\b/i;

/** "Pick up my meds at two, same street" is where they are already. */
const sameStreet = (all: Thing[]): Thing[] =>
  all.map((one) => {
    if (!/^(?:the |on the |in the )?(?:same|next door)\b/i.test(one.where)) return one;
    const before = all
      .filter(({ start, place }) => start < one.start && place !== "online" && place !== "home")
      .toSorted((a, b) => b.start - a.start)[0];
    return before ? { ...one, where: before.where } : one;
  });

/** Nobody was asked about what was not on the list. They wrote an hour for it, so that is when it is. */
function senseOfAdded(
  one: Thing,
  list: readonly string[],
  added: Sensed["missing"],
): (SensedThing & { opens?: boolean }) | undefined {
  const of = list.includes(one.key)
    ? undefined
    : added.find(({ title, start }) => minuteIn(start) === one.start && sharesAWord(title, one.title));
  if (!of) return undefined;
  const opens = WHEN_OPEN.test(of.said) || WHEN_OPEN.test(of.title);
  return {
    n: 0,
    can: of.can,
    town: of.town,
    wait: "no",
    move: opens ? "yes" : "no",
    minutes: opens ? A_MOMENT : 0,
    hit: true,
    opens,
  };
}

/** They planned the day themselves, and it worked. So what we only guess the length of is over when the next one begins. */
function nextAfter(all: readonly Thing[], one: Thing, travel: Minute): Minute {
  const next = all
    .filter(
      ({ key, start, doer, due, ours }) =>
        key !== one.key && start > one.start && doer === one.doer && !due && !ours,
    )
    .toSorted((a, b) => a.start - b.start)[0];
  if (!next) return Infinity;
  const isNear =
    (next.where === one.where && (next.place === one.place || next.where === HOME)) ||
    next.place === "online" ||
    one.place === "online";
  return next.start - (isNear ? 0 : travel);
}

/** "The application closes at six" is by when you have to be done with it, and that is on the list already. */
const isOnlyTheEnd = (all: readonly Thing[], { key, title, due }: Thing) =>
  // "The repair man opens at ten" is nothing that you do.
  /\S opens$/i.test(title) ||
  (/\b(?:closes?|closing|shuts?|deadline|(?:is )?due)$/i.test(title) &&
    all.some(
      (other) => other.key !== key && !!due && other.due?.by === due.by && sharesAWord(other.title, title),
    ));

/** "Be there from 11 to 12" next to "Gas inspector, 11 to 12": that is what being there is for. */
const isOnlyBeingThere = (all: readonly Thing[], { key, title, start, end, doer }: Thing) =>
  /^(?:be|stay) (?:there|here|in|home|at home|at the (?:flat|house))$/i.test(title) &&
  all.some(
    (other) =>
      other.key !== key &&
      other.doer === doer &&
      other.start < end &&
      other.end > start &&
      // The shift at the library is no reason to be at the house.
      (other.where === HOME || other.place === "home"),
  );

/** Only what is on the list a second time goes, or what never had an hour of its own. A visit that they wrote down stays. */
const isNothing = (all: readonly Thing[], one: Thing) =>
  !!one.due ||
  !!one.ours ||
  all.some(
    (other) =>
      other.key !== one.key &&
      (same(other.title, one.title) ||
        // "Grab the cake" at nine, and "Pick up the cake" when it is ready.
        (same(other.where, one.where) && sharesAWord(one.title, other.title)) ||
        (isFetched(one.title) &&
          isFetched(other.title) &&
          other.start < one.start &&
          other.with.some((who) => one.with.includes(who)))),
  );
