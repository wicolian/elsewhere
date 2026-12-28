// Somebody who understands people has read what they wrote, all of it at once, and says what is on that day, what is wrong with
// it, and what a friend would suggest. The words are theirs. The hours are checked here and by `problems`, like everybody
// else's: whoever reads well can still count badly.
import { HOME, PLACE_KINDS } from "../types.ts";
import type { Block, Day, Firm, Minute, Person, PlaceKind, Step, Suggestion, Thing } from "../types.ts";
import { hourOf, problems, saidNoTo } from "../problems.ts";
import { list, upper } from "../words.ts";
import { DOES, followed } from "./change.ts";
import { hoursOf, nameOfTrouble } from "./troubles.ts";

export type Friend = {
  /** What time it is where they are, when they said so. */
  now: Minute | null;
  /** The last thing that has happened already. */
  since?: Minute | null;
  facts: string[];
  people: { name: string; is: string; can: string }[];
  stops: Stop[];
  away: { who: string; from: string; until: string; why: string }[];
  problem: string;
  plans: { says: string; steps: ToldStep[]; open: string; messages: Told[] }[];
};
type Stop = {
  n: number;
  title: string;
  start: string;
  end: string;
  place: string;
  kind: string;
  who: string;
  with: string[];
  big: boolean;
  fixed: boolean;
  earliest: string;
  latest: string;
  today: boolean;
  person: boolean;
  light: boolean;
  wrong: string;
  taken: boolean;
  after: number[];
  can: string[];
  cannot: string[];
};
type Told = { to: string; asks: boolean; text: string };
export type ToldStep = {
  n: number | null;
  do: string;
  says: string;
  title: string;
  start: string;
  end: string;
  who: string;
  with: string[] | null;
  place: string;
};

const TITLE = 60,
  SAYS = 160,
  MESSAGE = 400,
  NAME = 40,
  MOST_PEOPLE = 12,
  MOST_STOPS = 16,
  MOST_PLANS = 8,
  MOST_STEPS = 10,
  MOST_FACTS = 10;
const DAY = 24 * 60,
  LATEST = 36 * 60,
  A_WHILE = 45,
  TRAVEL = 20;

export const line = (given: unknown, most: number): string => {
  if (typeof given !== "string") return "";
  const text = given
    .replace(/\s+/g, " ")
    // Nobody here writes with dashes, and a model does.
    .replace(/\s*[—–]\s*/g, ", ")
    .trim();
  if (text.length <= most) return text;
  const cut = text.slice(0, most);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), most / 2)).replace(/[,;:\s]+$/, "");
};
const rows = (given: unknown): Record<string, unknown>[] =>
  Array.isArray(given) ? given.filter((one) => typeof one === "object" && one !== null) : [];
const names = (given: unknown): string[] =>
  Array.isArray(given) ? given.map((one) => line(one, NAME)).filter(Boolean) : [];
const numbers = (given: unknown): number[] =>
  Array.isArray(given) ? given.map(Number).filter(Number.isInteger) : [];

/** The object in what a model wrote, whatever it wrote around it. */
export function jsonIn(written: string): Record<string, unknown> | null {
  const from = written.indexOf("{"),
    until = written.lastIndexOf("}");
  if (from < 0 || until < from) return null;
  // The ideas come last. When a bracket is wrong in them, or they were cut off, the day before them still counts.
  const ideas = written.search(/,\s*"plans"\s*:/);
  return (
    parsed(written.slice(from, until + 1)) ?? (ideas > from ? parsed(`${written.slice(from, ideas)}}`) : null)
  );
}
function parsed(written: string): Record<string, unknown> | null {
  try {
    return JSON.parse(written) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Said in so many words, and not ticked. */
const IS_TAKEN = /\b(?:double[- ]?booked|both need|at once|already taken|is taken)\b/i;

/** What a model wrote, as far as it can be used. Null when there is no day in it. */
export function asFriend(written: string): Friend | null {
  const all = jsonIn(written);
  if (!all) return null;
  const stops = rows(all.stops)
    .slice(0, MOST_STOPS)
    .map((one) => ({ ...one, by: line(one.takenBy, NAME) }) as Record<string, unknown> & { by: string })
    .map((one, i): Stop => ({
      n: Number.isInteger(Number(one.n)) ? Number(one.n) : i + 1,
      title: upper(line(one.title, TITLE)).replace(/[.!]+$/, ""),
      ...{ start: line(one.start, 5), end: line(one.end, 5) },
      ...{ place: line(one.place, NAME), kind: line(one.kind, NAME).toLowerCase() },
      ...{ who: line(one.who, NAME), with: names(one.with) },
      ...{ big: one.big === true, fixed: one.fixed === true, today: one.today !== false },
      ...{ earliest: line(one.earliest, 5), latest: line(one.latest, 5) },
      ...{ person: one.person === true, light: one.light === true },
      wrong: line(one.wrong, SAYS) || (one.by && `Somebody else is there at that hour: ${one.by}.`),
      taken: !!one.by || IS_TAKEN.test(line(one.wrong, SAYS)),
      ...{ after: numbers(one.after), can: names(one.can), cannot: names(one.cannot) },
    }))
    .filter(({ title, start }) => title && minuteOf(start) !== null);
  if (!stops.length) return null;
  return {
    now: minuteOf(line(all.now, 5)),
    since: minuteOf(line(all.since, 5)),
    facts: (Array.isArray(all.facts) ? all.facts : [])
      .map((one) => line(one, SAYS))
      // Our own guess about every way, which they never said.
      .filter((one) => one && !/\bbetween (?:two|any two) places\b/i.test(one))
      .slice(0, MOST_FACTS),
    people: rows(all.people)
      .slice(0, MOST_PEOPLE)
      .map((one) => ({
        ...{ name: upper(line(one.name, NAME)), is: line(one.is, NAME), can: line(one.can, SAYS) },
      }))
      .filter(({ name }) => name && !isYou(name)),
    stops,
    away: rows(all.away).map((one) => ({
      ...{ who: line(one.who, NAME), from: line(one.from, 5), until: line(one.until, 5) },
      why: line(one.why, SAYS),
    })),
    // "Nothing is wrong", and something is: then that is what is wrong.
    problem: line(all.problem, SAYS) || (stops.find(({ wrong }) => wrong)?.wrong ?? ""),
    plans: asPlans(all.plans),
  };
}

export const asPlans = (given: unknown): Friend["plans"] =>
  rows(given)
    .slice(0, MOST_PLANS)
    .map((plan) => ({
      ...{ says: line(plan.says, SAYS), open: line(plan.open, SAYS) },
      messages: rows(plan.messages)
        .slice(0, MOST_PEOPLE)
        .map((one) => ({ to: line(one.to, NAME), asks: one.asks === true, text: line(one.text, MESSAGE) }))
        .filter(({ to, text }) => to && text && !isYou(to)),
      steps: rows(plan.steps)
        .slice(0, MOST_STEPS)
        .map((step) => ({
          n: step.n === null || step.n === undefined || step.n === "" ? null : Number(step.n),
          ...{ do: line(step.do, NAME), says: line(step.says, SAYS), title: line(step.title, TITLE) },
          ...{ start: line(step.start, 5), end: line(step.end, 5) },
          with: Array.isArray(step.with) ? names(step.with) : null,
          ...{ who: line(step.who, NAME), place: line(step.place, NAME) },
        })),
    }));

const isYou = (name: string) => /^(?:you|me|i|myself|the writer)$/i.test(name.trim());
export function minuteOf(time: string): Minute | null {
  const [, hour, minute] = /^(\d{1,2}):(\d{2})$/.exec(time) ?? [];
  if (hour === undefined) return null;
  const at = Number(hour) * 60 + Number(minute);
  return at <= LATEST ? at : null;
}
export const asTime = (at: Minute) =>
  `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
const slug = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/, "");
const plain = (name: string) =>
  name
    .toLowerCase()
    .replace(/^(?:my|your|our|the) /, "")
    .trim();
/** "Mrs Dolan" and "Dolan", "your wife Orla" and "Orla". */
const isSame = (a: string, b: string) => {
  const [x, y] = [plain(a), plain(b)];
  return (
    x === y || (x.length > 2 && y.length > 2 && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `)))
  );
};
const kindOf = (kind: string): PlaceKind =>
  PLACE_KINDS.includes(kind as PlaceKind) ? (kind as PlaceKind) : "other";
const whereOf = (place: string, kind: PlaceKind) =>
  kind === "home" || /^(?:at )?home$/i.test(place)
    ? HOME
    : kind === "online"
      ? "Online"
      : place
        ? upper(place)
        : upper(kind === "other" ? "somewhere" : kind);

/** The people of a day, whoever was in it first, and how to find one of them by a name somebody wrote. */
function peopleOf(before: Day, friend: Friend) {
  const people = [...before.people],
    find = (name: string): string | null =>
      !name
        ? null
        : isYou(name)
          ? (people.find(({ role }) => role === "you")?.key ?? null)
          : ((
              people.find((one) => one.role !== "you" && plain(one.name) === plain(name)) ??
              people.find((one) => one.role !== "you" && isSame(one.name, name))
            )?.key ?? null);
  for (const { name, is, can } of friend.people) {
    const key = find(name),
      had = people.findIndex((one) => one.key === key),
      note = can ? { note: can } : {};
    if (had >= 0) {
      if (can && people[had]!.note !== can) people[had] = { ...people[had]!, ...note };
      continue;
    }
    if (people.length > MOST_PEOPLE) break;
    const isWork = /colleague|business|customer|client|boss/i.test(is);
    let own = slug(name) || "somebody";
    for (let n = 2; people.some((one) => one.key === own); n++) own = `${slug(name)}-${n}`;
    people.push({
      ...{ key: own, name },
      role: /child/i.test(is) ? "child" : /business|customer|client/i.test(is) ? "desk" : "adult",
      side: isWork ? "work" : "home",
      ink: 1 + ((people.length - 1) % 7),
      ...note,
    });
  }
  return { people, find };
}

/** The day as whoever read it understood it. `before` is empty when they have just told it, and else the one they told more about. */
export function befriended(before: Day, friend: Friend): Day {
  const { people, find } = peopleOf(before, friend),
    here = people.find(({ role }) => role === "you")!.key;
  const everybody = (all: string[]) => [...new Set(all.flatMap((name) => find(name) ?? []))];
  const keys = new Map<number, string>();
  const old = before.things;
  for (const { n, title } of friend.stops) {
    const known =
      old[n - 1] ?? old.find((one) => one.title === title && ![...keys.values()].includes(one.key));
    let key = known && ![...keys.values()].includes(known.key) ? known.key : slug(title) || "thing";
    const base = key;
    for (
      let i = 2;
      [...keys.values()].includes(key) || (key !== known?.key && old.some((t) => t.key === key));
      i++
    )
      key = `${base}-${i}`;
    keys.set(n, key);
  }
  let last = 0;
  const things = friend.stops.map((stop): Thing => {
    let start = minuteOf(stop.start)!,
      end = minuteOf(stop.end) ?? start + A_WHILE;
    // They go through the day in order: "home at 00:30" after a shift is the night after it.
    if (start < 5 * 60 && last > 18 * 60) start += DAY;
    // "Keys back by noon" has only the end. A night shift is over the next morning, and nothing else goes on past midnight.
    if (end === start && minuteOf(stop.latest) === end) start = Math.max(0, start - A_QUARTER);
    if (end === start) end += A_QUARTER;
    if (end <= start) end = end + DAY - start <= A_SHIFT ? end + DAY : start + A_WHILE;
    last = start;
    const kind = kindOf(stop.kind),
      who = find(stop.who),
      child = people.find(({ key, role }) => key === who && role === "child")?.key,
      // A child is in it. Whoever takes them there does it.
      doer = child || (who === null && !stop.wrong) ? here : who,
      others = everybody([...stop.with, ...(child ? [stop.who] : [])]).filter((one) => one !== doer);
    const firm: Firm[] = [
      ...(stop.fixed ? (["time"] as const) : []),
      ...(stop.person ? (["who"] as const) : []),
      ...(stop.fixed && kind !== "online" && kind !== "home" ? (["place"] as const) : []),
      ...(stop.today && !stop.wrong ? (["today"] as const) : []),
    ];
    const [earliest, latest] = [minuteOf(stop.earliest), minuteOf(stop.latest)];
    // The hours it has now are inside, whatever they say: that is when it is.
    const within =
      earliest === null && latest === null
        ? {}
        : { within: { from: Math.min(earliest ?? 0, start), until: Math.max(latest ?? LATEST, end) } };
    const after = stop.after.flatMap((n) => {
      const key = keys.get(n);
      return key && key !== keys.get(stop.n) ? [key] : [];
    });
    const [can, cannot] = [everybody(stop.can), everybody(stop.cannot)];
    const was = old.find(({ key }) => key === keys.get(stop.n));
    return {
      ...{ key: keys.get(stop.n)!, title: stop.title, place: kind, where: whereOf(stop.place, kind) },
      ...{ start, end, doer, with: others, weight: stop.big ? 3 : stop.today ? 2 : 1 },
      ...{ firm, light: stop.light, state: "on" as const, stuck: stop.wrong || null },
      ...(was?.whose === undefined ? {} : { whose: was.whose }),
      ...(was?.ride === undefined ? {} : { ride: was.ride }),
      ...(after.length ? { after } : {}),
      ...(stop.taken && stop.wrong ? { taken: true as const } : {}),
      ...within,
      can: can.filter((one) => one !== doer && !cannot.includes(one)),
      ...(cannot.length ? { cannot } : {}),
    };
  });
  const blocks = friend.away.flatMap((one, i): Block[] => {
    const who = find(one.who),
      from = minuteOf(one.from) ?? 0,
      until = minuteOf(one.until) ?? DAY;
    if (!who || until <= from) return [];
    // What they do then is on the day itself: nobody is kept from their own meeting by it.
    const isIn = things.some(
      (thing) => (thing.doer === who || thing.with.includes(who)) && thing.start < until && thing.end > from,
    );
    if (isIn && who === here) return [];
    // "Mori is presenting at the client" is that presentation, and not a reason why Mori can't be there.
    const isThat = things.some(
      (thing) =>
        (thing.doer === who || thing.with.includes(who)) &&
        thing.start <= from + A_WHILE &&
        thing.end >= until - A_WHILE,
    );
    if (isThat) return [];
    const name = people.find(({ key }) => key === who)!.name;
    return [
      {
        ...{ key: `away-${who}-${i + 1}`, who, from, until: until >= DAY - 1 ? LATEST : until, where: null },
        why: one.why || `${name} has no time then`,
      },
    ];
  });
  // Whoever read it put the reason for a gap down as a day without that person. What they do in it stands.
  const kept = blocks.filter(
    ({ who, from, until }) =>
      !things.some(
        (thing) => thing.doer === who && thing.start >= from && thing.end <= until && !thing.stuck,
      ),
  );
  const hour = friend.now ?? friend.since ?? before.friend?.hour;
  const dayAt = (hour: Minute | undefined): Day => ({
    ...before,
    travel: between(things, here, before.travel || TRAVEL),
    wrong: friend.problem || null,
    ...{ people, things, blocks: kept },
    friend: {
      problem: friend.problem,
      facts: friend.facts,
      plans: [],
      ...(hour === undefined ? {} : { hour }),
      ...(!friend.problem && (before.friend?.problem || before.friend?.solved)
        ? { solved: true as const }
        : {}),
    },
  });
  // "It is 9 pm now", and the shift that nobody can drive begins at 5:30: then that is the evening before.
  const isEvening = !problems(dayAt(hour)).length && problems(dayAt(undefined)).length > 0,
    day = dayAt(isEvening ? undefined : hour);
  delete day.troubles;
  const told = {
    ...day,
    friend: { ...day.friend!, plans: friend.plans.map((plan) => suggested(day, plan)) },
  };
  return asTheySaid(withFine(told));
}

/**
 * Whether they mean another day than the one that is nearly over. It is noon, and they write "it is 7:20 and the car won't
 * start": then nothing they are worried about is still ahead of them, and no plan could help.
 */
export function isAnotherDay(before: Day, friend: Friend): boolean {
  const { minute } = before;
  if (minute <= 0) return false;
  if (friend.now !== null && Math.abs(friend.now - minute) > AN_HOUR_OR_SO) return true;
  const day = befriended({ ...before, minute: 0 }, { ...friend, now: null, since: null });
  // They wrote down when it is, and that is about now. Then it is today, unless all that worries them would be over.
  if (friend.now !== null) return problems(day).length > 0 && !problems({ ...day, minute }).length;
  return problems(day).length
    ? !problems({ ...day, minute }).length
    : day.things.filter(({ end }) => end <= minute).length * 2 >= day.things.length;
}
const AN_HOUR_OR_SO = 90;
const A_QUARTER = 15;
const A_SHIFT = 14 * 60;

/** Tea with a child while the soup cooks: when no way out touches it, it was never a problem. */
function withFine(day: Day): Day {
  const found = hoursOf(day),
    now = found.filter(({ kind }) => kind !== "stuck" && kind !== "nobody");
  // Nothing is wrong, says whoever read all of it. Then they live like this every day.
  if (!day.friend!.problem && now.length)
    return { ...day, friend: { ...day.friend!, fine: now.map(nameOfTrouble) } };
  // Eirik signs with you at the bank, and he "is on the mainland". Whoever read it saw nothing wrong with that.
  const there = now.filter(
    ({ kind, things, block }) =>
      // The way from one thing to the next is a guess of ours. When it is what worries them, they said so: see `asTheySaid`.
      kind === "travel" ||
      (things.every(({ stuck }) => !stuck) &&
        ((block && !block.key.startsWith("first-")) ||
          (kind === "clash" && isMeanwhile(day, things[0]!, things[1]!)))),
  );
  if (there.length && (there.length < found.length || there.every(({ kind }) => kind === "travel"))) {
    const fine = [...(day.friend!.fine ?? []), ...there.map(nameOfTrouble)];
    return withFine({ ...day, friend: { ...day.friend!, fine } });
  }
  const ways = day.friend!.plans.filter(({ open }) => !open).map(({ steps }) => followed(day, steps).day);
  if (!now.length || ways.length < 2) return day;
  const left = ways.map((way) => new Set(hoursOf(way, day).map(nameOfTrouble)));
  const fine = now.map(nameOfTrouble).filter((name) => left.every((one) => one.has(name)));
  return fine.length
    ? { ...day, friend: { ...day.friend!, fine: [...(day.friend!.fine ?? []), ...fine] } }
    : day;
}

/** The shop is open all day, and at eleven the insulin comes. Karim is there too, so at one you can go. */
function isMeanwhile(day: Day, a: Thing, b: Thing): boolean {
  const [long, short] = a.end - a.start > b.end - b.start ? [a, b] : [b, a];
  if (short.start < long.start || short.end > long.end) return false;
  const isThere = (key: string) =>
    !short.with.includes(key) &&
    short.doer !== key &&
    day.people.find((one) => one.key === key)?.role === "adult";
  return short.where === long.where || (long.end - long.start >= 180 && long.with.some(isThere));
}

/** They planned their day themselves, so from one thing to the next there was time enough. */
function between(things: readonly Thing[], who: string, usual: number): number {
  const all = things
    .filter((one) => one.doer === who && !one.stuck && one.place !== "online")
    .sort((a, b) => a.start - b.start);
  const gaps = all.flatMap((one, i) => {
    const next = all[i + 1];
    return next && next.start >= one.end && next.where !== one.where ? [next.start - one.end] : [];
  });
  return Math.min(usual, ...gaps);
}

/** "You have no gift": that is "Buy a gift", and not the gym before it. */
function meantBy(problem: string, things: readonly Thing[]): string | undefined {
  const wordsOf = (text: string) => new Set(text.toLowerCase().match(/\p{L}{4,}/gu) ?? []),
    said = wordsOf(problem);
  const [most] = things
    .map(({ key, title }) => ({ key, many: [...wordsOf(title)].filter((word) => said.has(word)).length }))
    .sort((a, b) => b.many - a.many);
  return most?.many ? most.key : undefined;
}
/** A day with a trouble that shows nowhere on it: then it is about whatever the first way out changes. */
function asTheySaid(day: Day): Day {
  const { problem, plans } = day.friend!;
  if (!problem) return day;
  // "The stolen bike changes nothing today": nothing to solve then.
  const isNothing = ({ steps, open }: Suggestion) => {
    const { day: after, done, refused } = followed(day, steps);
    return (
      !open &&
      steps.length > 0 &&
      !refused.length &&
      done.every((step) => step.do === "keep") &&
      !hoursOf(after).length
    );
  };
  if (plans.length && plans.every(isNothing))
    return {
      ...{ ...day, wrong: null, things: day.things.map((one) => ({ ...one, stuck: null })) },
      friend: { ...day.friend!, problem: "", plans: [] },
    };
  if (problems(day).length) return day;
  const steps = plans[0]?.steps ?? [],
    first = meantBy(problem, day.things) ?? steps.find((step) => step.thing && step.do !== "keep")?.thing,
    extra = first ? undefined : steps.find((step) => step.do === "new" && step.who === undefined);
  // "Go to the bank at 11 with your passport." That is on the day now, and not done yet.
  if (extra) {
    const { day: after } = followed(day, [extra]),
      added = after.things.at(-1)!;
    if (after.things.length > day.things.length)
      return {
        ...day,
        things: [...day.things, { ...added, stuck: problem }].sort((a, b) => a.start - b.start),
        friend: {
          ...day.friend!,
          plans: plans.map((plan) => ({
            ...plan,
            steps: plan.steps.map((step) =>
              step.do === "new" && step.title === extra.title
                ? { ...step, do: "move" as const, thing: added.key }
                : step,
            ),
          })),
        },
      };
  }
  const since = steps[0]?.start ?? hourOf(day),
    ahead = day.things.filter((one) => one.end > hourOf(day));
  // "Take a taxi at 8:10" is about whatever comes after it.
  const about = first ?? (ahead.find((one) => one.start >= since) ?? ahead.at(-1))?.key;
  return {
    ...day,
    things: day.things.map((one) => (one.key === about ? { ...one, stuck: problem } : one)),
  };
}

export const whoIs = (day: Day, name: string): string | null =>
  !name
    ? null
    : isYou(name)
      ? day.people.find(({ role }) => role === "you")!.key
      : (day.people.find((one) => one.role !== "you" && isSame(one.name, name))?.key ?? null);

const IS_OFF: ReadonlySet<string> = new Set(["skip", "later"]);
const you = (day: Day) => day.people.find(({ role }) => role === "you")!.key;
/** Whoever was to do it has said no. */
export const hasRefused = (day: Day, thing: Thing) =>
  day.blocks.some((block) => block.who === thing.doer && saidNoTo(block, thing));

const OTHER_DAY =
  /\b(?:tomorrow|another|other|next|days?|week(?:end|s)?|month|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;

/** The steps of a plan with the keys of this day in them. The numbers are the places in `day.things`. */
export function suggested(day: Day, plan: Friend["plans"][number]): Suggestion {
  const find = (name: string) => whoIs(day, name);
  return {
    says: plan.says,
    open: plan.open || null,
    steps: plan.steps.flatMap((told): Step[] => {
      const act = DOES.find((one) => one === told.do.toLowerCase()) ?? "move",
        // "Lunch moves to 1:30" is later, and still today.
        what = act === "later" && minuteOf(told.start) !== null && !OTHER_DAY.test(told.says) ? "move" : act,
        // Something new with a name of its own is new, whatever number they gave it.
        thing = told.n === null || (what === "new" && told.title) ? undefined : day.things[told.n - 1];
      if (!thing && (what !== "new" || !(told.title || told.says) || minuteOf(told.start) === null))
        return [];
      const [start, end, named] = [minuteOf(told.start), minuteOf(told.end), find(told.who)];
      // "Sign for it yourself", after Jess has said no: whoever is not named is you.
      const isLeft = thing !== undefined && !named && hasRefused(day, thing) && !IS_OFF.has(what),
        who = isLeft ? you(day) : named;
      return [
        {
          do: isLeft || (thing && what === "new") ? "move" : what,
          says: told.says ? `${upper(told.says).replace(/[.!]+$/, "")}.` : "",
          ...(thing ? { thing: thing.key } : { title: told.title || told.says }),
          ...(start === null ? {} : { start }),
          ...(end === null ? {} : { end }),
          ...(who === null ? {} : { who }),
          ...(told.with ? { with: told.with.flatMap((name) => find(name) ?? []).join() } : {}),
          ...(told.place ? { place: told.place } : {}),
        },
      ];
    }),
  };
}
/** The day in the form it was read in, for whoever goes on from there. The numbers are the places in `day.things`. */
export function toldAgain(day: Day): object {
  const name = (key: string | null) => {
    const one = day.people.find((person) => person.key === key);
    return one ? (one.role === "you" ? "you" : one.name) : null;
  };
  const all = (keys: readonly string[] = []) => keys.flatMap((key) => name(key) ?? []);
  const noes = day.blocks.flatMap(({ who, about, why }) => {
    const thing = day.things.find(({ key }) => key === about);
    return thing ? [`${name(who) ?? "Somebody"} to "${thing.title}" at ${asTime(thing.start)}. ${why}`] : [];
  });
  /** Who said no to it today. As far as the plans go, nobody has it then. */
  const refusing = (thing: Thing) =>
    day.blocks.filter((block) => saidNoTo(block, thing)).map(({ who }) => who);
  return {
    ...(hourOf(day) < 0
      ? { day: 'It has not begun yet. When they say "tomorrow" they mean this very day.' }
      : { now: asTime(hourOf(day)) }),
    travel: `${day.travel} minutes between two places`,
    problem: day.wrong ?? "",
    ...(day.friend?.facts?.length ? { facts: day.friend.facts } : {}),
    people: day.people
      .filter(({ role }) => role !== "you")
      .map((one) => ({
        name: one.name,
        is:
          one.role === "child"
            ? "child"
            : one.role === "desk"
              ? "business"
              : one.side === "work"
                ? "colleague"
                : "adult",
        ...(one.note ? { can: one.note } : {}),
        ...(one.saidNo || day.blocks.some(({ who, about }) => who === one.key && about !== undefined)
          ? { said: "said no today, ask nothing more of them" }
          : {}),
      })),
    stops: day.things.map((one, i) => ({
      ...{ n: i + 1, title: one.title, start: asTime(one.start), end: asTime(one.end) },
      ...{ place: one.where, kind: one.place },
      ...{ who: refusing(one).includes(one.doer!) ? null : name(one.doer), with: all(one.with) },
      ...(one.state === "on" ? {} : { state: one.state === "off" ? "called off" : "another day" }),
      ...{ big: one.weight === 3, fixed: one.firm.includes("time"), today: one.firm.includes("today") },
      ...{ person: one.firm.includes("who"), light: one.light },
      ...(one.within && one.within.from > 0 ? { earliest: asTime(one.within.from) } : {}),
      ...(one.within && one.within.until < LATEST ? { latest: asTime(one.within.until) } : {}),
      ...(one.ride && one.ride !== "lost" ? { ride: name(one.ride) ?? one.ride } : {}),
      ...(one.stuck
        ? { wrong: one.stuck, ...(one.taken ? { takenBy: "somebody else" } : {}) }
        : refusing(one).length
          ? {
              wrong: `${list(all(refusing(one)))} said no to this. Somebody else does it, or they do it themselves.`,
            }
          : {}),
      ...(one.after
        ? { after: one.after.map((key) => day.things.findIndex((other) => other.key === key) + 1) }
        : {}),
      ...(one.can?.length ? { can: all(one.can.filter((who) => !refusing(one).includes(who))) } : {}),
      ...(one.cannot?.length || refusing(one).length
        ? { cannot: all([...(one.cannot ?? []), ...refusing(one)]) }
        : {}),
    })),
    ...(day.friend?.plans.length ? { ideas: day.friend.plans.map(({ says }) => says) } : {}),
    ...(day.wishes?.length ? { "they ask of every plan": day.wishes.map(({ says }) => says) } : {}),
    ...(noes.length ? { "said no": noes } : {}),
    away: day.blocks
      .filter(({ about }) => about === undefined)
      .map((one) => ({
        ...{
          who: name(one.who),
          from: asTime(one.from),
          until: asTime(Math.min(one.until, DAY)),
          why: one.why,
        },
      })),
  };
}
