import {
  clock,
  doesThing,
  inside,
  list,
  measure,
  nameOf,
  nameThing,
  originOf,
  TEMPERS,
  toTell,
  unheard,
  upper,
  wayIn,
  wayThere,
  type Day,
  type Measure,
  type TemperKey,
  type Thing,
  type Unkept,
} from "day-rules";
import type { Plan } from "../../live/types";
import { count } from "../../../convex/phone/wording";
import { goneBefore, itStays, shifts } from "./trade";
import { clamp, type Model, place } from "../../land/layout";

export function title(t: Thing) {
  if (t.title === "Swimming with Leo") return "Swim with Leo";
  if (t.title === "Birthday dinner for Jo") return "Jo’s birthday";
  return t.title;
}
export function difference(day: Day, t: Thing, was?: Thing) {
  if (t.state !== "on") return t.state === "off" ? "Off" : "Another day";
  if (!was) return "New";
  if (was.start !== t.start) return "Was " + clock(was.start);
  if (t.doer !== was.doer) return nameOf(day, t.doer);
  if (t.where !== was.where) return t.place === "home" ? "At home" : t.where;
  if (t.end !== was.end) return "Ends " + clock(t.end);
  if (t.ride !== was.ride && t.ride && t.ride !== "lost") {
    const driver = day.people.find(({ key }) => key === t.ride);
    return driver ? `${driver.name} drives` : "By taxi";
  }
  const lost = was.with.find((k) => !t.with.includes(k));
  return lost ? "Without " + nameOf(day, lost) : upper(wayThere(day, t) ?? "");
}

/** What no plan can do is said once, above them, and not in every row. */
export const canBeKept = ({ never }: Unkept) => !never;

/** Your own people first, and then the dentist. */
const named = (day: Day, letters: { to: string }[]) =>
  letters
    .map(({ to }) => day.people.find(({ key }) => key === to))
    .filter((person) => person !== undefined)
    .sort((a, b) => +(a.role === "desk") - +(b.role === "desk"))
    .map(({ name }) => inside(name));

/** Who has to say yes, in a word or two. */
export function askedIn(real: Day, day: Day, { letters }: Plan): string {
  const names = [
    ...named(
      day,
      letters.filter((l) => l.asks),
    ),
    ...agreeing(real, day, letters),
  ];
  if (names.length) return "Asks " + list(names);
  const yours = tellsOf(real, day);
  return yours ? upper(yours) : "Asks nobody";
}
/** Whom no message can reach, so that you tell them: "you tell the client". */
function tellsOf(real: Day, day: Day): string | null {
  const who = toTell(real, day)
    .filter(({ says }) => says.startsWith("Tell "))
    .map(({ who }) => who);
  return who.length ? `you tell ${list(some([...new Set(who)], 2))}` : null;
}

/**
 * On a day of your own: whoever has a part in something that gets another hour has to agree, also when the plan has no message for
 * them. The dentist never gets one.
 */
function agreeing(real: Day, day: Day, letters: Plan["letters"]): string[] {
  if (!real.friend) return [];
  const isMoved = (key: string) => {
    const was = real.things.find((one) => one.key === key),
      now = day.things.find((one) => one.key === key);
    return !!was && now?.state === "on" && (now.start !== was.start || now.place !== was.place);
  };
  const friends = day.things
    .filter(({ key }) => isMoved(key))
    .flatMap((one) => one.with)
    .filter((who) => !letters.some(({ to }) => to === who))
    .filter((who) => ["adult", "desk"].includes(day.people.find(({ key }) => key === who)?.role ?? ""));
  const outside = new Map<string, string>();
  for (const { who, news } of unheard(real, day)) outside.set(news[0]!.now.key, who);
  for (const { who, thing, says } of toTell(real, day)) if (says.startsWith("Tell ")) outside.set(thing, who);
  return [
    ...named(
      day,
      [...new Set(friends)].map((to) => ({ to })),
    ),
    ...new Set([...outside].filter(([thing]) => isMoved(thing)).map(([, who]) => who)),
  ];
}

/** Every thing that changes in a few words. What is too small to say is left out. */
function briefly(day: Day, changes: Plan["changes"]): string[] {
  const says = new Map<string, string>(),
    rides = new Map<string, string[]>();
  for (const change of changes) {
    const { kind, thing } = change;
    // "You take a taxi to the gym and to Leo’s school" is one thing to know, and not two.
    const [way, goal] = rideIn(change) ?? [];
    if (way && goal) {
      rides.set(way, [...(rides.get(way) ?? []), goal]);
      continue;
    }
    const t = day.things.find((t) => t.key === thing);
    const does = t && !t.light && brief(day, kind, t);
    if (!does) continue;
    // Later and online is one change of one thing: "Big pitch at 6 pm online".
    const label = title(t),
      before = says.get(thing);
    says.set(
      thing,
      before?.startsWith(label) && does.startsWith(label)
        ? before + does.slice(label.length)
        : (before ?? does),
    );
  }
  return [...says.values(), ...[...rides].map(([way, goals]) => `${way} to ${goals.join(" and to ")}`)];
}
type Step = Pick<Plan["changes"][number], "kind" | "says">;
/** "You take a taxi" and "the gym". */
function rideIn({ kind, says }: Step): [string, string] | null {
  const [, way, goal] = (kind === "ride" && /^(.+?)(?: from .+?)? to (.+)\.$/.exec(says)) || [];
  return way && goal ? [way, goal] : null;
}
/** Every step in a sentence. Whoever takes four taxis reads that once. */
export function told(steps: Step[]): string[] {
  const all: { says: string; way?: string; goals: string[] }[] = [];
  for (const step of steps) {
    const [way, goal] = rideIn(step) ?? [],
      same = way && all.find((one) => one.way === way);
    if (same) same.goals.push(...(same.goals.includes(goal!) ? [] : [goal!]));
    else all.push({ says: step.says, way, goals: goal ? [goal] : [] });
  }
  return all.map(({ says, way, goals }) =>
    goals.length < 2
      ? says
      : goals.length === 2
        ? `${way} to ${goals.join(" and to ")}.`
        : `${way} to all ${count(goals.length).toLowerCase()} places.`,
  );
}
/** So much of a sentence was in the headline already. */
const MOST = 0.55;
const wordsOf = (says: string) => says.toLowerCase().match(/[\p{L}]{4,}|\d[\d:]*/gu) ?? [];
/** Whether the headline said it already. An hour that was not in it is always news. */
export function isSaid(step: string, headline: string): boolean {
  const had = new Set(wordsOf(headline)),
    all = wordsOf(step);
  const news = all.filter((one) => !had.has(one));
  return all.length > 0 && !news.some((one) => /\d/.test(one)) && news.length <= all.length * (1 - MOST);
}
/** What goes on as it was. "Do the interview as planned" is no change. */
const isAsBefore = (real: Day, day: Day, key: string): boolean => {
  const was = real.things.find((one) => one.key === key),
    now = day.things.find((one) => one.key === key);
  const look = ({ state, start, end, doer, where, ride, with: others }: Thing) =>
    [state, start, end, doer, where, ride, ...others].join("|");
  return !!was && !!now && look(was) === look(now);
};

function brief(day: Day, kind: Plan["changes"][number]["kind"], t: Thing): string | null {
  const label = title(t);
  switch (kind) {
    case "moved":
      return label + " at " + clock(t.start);
    case "later":
      return label + " another day";
    case "dropped":
      return label + " is off";
    case "online":
      return label + " online";
    case "home":
      return label + " at home";
    case "handed":
    case "split":
      return t.doer === "you"
        ? null
        : upper(doesThing(day, t)) + (kind === "split" ? " from " + clock(t.start) : "");
    case "shortened":
      return label + " ends at " + clock(t.end);
    default:
      return null;
  }
}

/** So many fit in two lines on a phone. */
const FEW = 3;
const STEPS = 2;
/** In the middle of a line "You" is not the start of anything. */
const inLine = (says: string[]) => says.map((one, i) => (i ? inside(one).replace(/^You\b/, "you") : one));
const some = (words: string[], most: number) =>
  words.length > most ? [...words.slice(0, most), `${words.length - most} more`] : words;

/** Who looks after whom because of this plan. */
const helpIn = (day: Day, touched: Set<string>) =>
  shifts(day)
    .filter(({ doer, thing }) => doer !== "you" && touched.has(thing))
    .map(
      ({ doer, what, from, until }) => `${nameOf(day, doer)} ${what} from ${clock(from)} to ${clock(until)}`,
    );

type Reason = { label: string; says: string; /** so many are left out */ more?: number };
/** The facts under what its planner says, in the same few lines for every plan: what it costs, and who has to agree. `said`: its words. */
export function reasons(real: Day, day: Day, plan: Plan, isWhole: boolean, said: string): Reason[] {
  const touched = new Set(plan.changes.map(({ thing }) => originOf(thing)));
  // What today is about, when it stays and its planner has not just said so. The rest that stays is no news.
  const stays = real.things
    .filter((t) => t.state === "on" && t.weight === 3 && !t.light && !touched.has(originOf(t.key)))
    .filter((t) => !said.includes(itStays(t, day)))
    .map(title);
  const care = helpIn(day, touched);
  // What does not happen is the dearest part of a plan. It is never hidden in "2 more".
  const lost = day.things.filter((t) => t.state !== "on" && !t.light && touched.has(originOf(t.key)));
  const isLost = new Set(lost.map(({ key }) => key));
  const short = briefly(
    day,
    plan.changes.filter(({ thing }) => !isLost.has(thing)),
  );
  // Never a plan that is fixed without a word about how.
  const gives =
    care.length || short.length || lost.length
      ? short
      : plan.changes.slice(0, 2).map(({ says }) => says.replace(/\.$/, ""));
  const asked = named(
      day,
      plan.letters.filter((l) => l.asks),
    ),
    asks = [...asked, ...agreeing(real, day, plan.letters)];
  const tells = plan.letters.length - asked.length,
    yours = tellsOf(real, day);
  const few = (label: string, all: string[]): Reason => {
    const most = isWhole || all.length <= FEW + 1 ? all.length : FEW;
    const more = all.length - most;
    return { label, says: more ? all.slice(0, most).join(", ") : list(all), more };
  };
  // On a day of your own whoever thought of the plan has said every step of it in a sentence.
  const news = plan.changes.filter(({ thing }) => !isLost.has(thing) && !isAsBefore(real, day, thing)),
    steps = real.friend ? told(news).filter((one) => !isSaid(one, said)) : [],
    most = isWhole || steps.length <= STEPS + 1 ? steps.length : STEPS;
  return [
    few("Stays", inLine(stays)),
    real.friend
      ? {
          label: "Changes",
          says: steps.slice(0, most).join(" "),
          more: steps.length - most,
        }
      : few("Changes", inLine([...care.slice(0, 1), ...gives, ...care.slice(1)])),
    { label: "Already off", says: list(goneBefore(real, day).map(title)) },
    {
      label: "Not today",
      says: list(lost.map((one, i) => (i && real.friend ? inLineOf(real, title(one)) : title(one)))),
    },
    asks.length
      ? {
          label: "Works if",
          says: `${upper(list(asks))} ${asks.length > 1 || areMany(asks[0]!) ? "say" : "says"} yes`,
        }
      : real.friend
        ? whoHears(real, day, plan)
        : {
            label: "Asks",
            says: ["Nobody", ...(tells ? [`tells ${tells}`] : []), ...(yours ? [yours] : [])].join(", "),
          },
    { label: "Note", says: meanwhile(real, day) ?? "" },
    { label: "Check first", says: checkFirst(real, day) ?? "" },
  ].filter(({ says }) => says);
}

/** Your child is ill at home and you talk to the client meanwhile. It can be done, and nobody should find that out at half past eleven. */
export function meanwhile(real: Day, day: Day): string | null {
  if (real.friend) return null;
  const yours = day.things.filter(({ state, doer }) => state === "on" && doer === "you"),
    big = yours.filter(({ light, weight }) => !light && weight === 3);
  for (const care of yours.filter(({ light }) => light)) {
    const child = care.with
        .map((who) => day.people.find(({ key }) => key === who))
        .find((one) => one?.role === "child"),
      during = child && big.find(({ start, end }) => care.start < end && start < care.end);
    if (during) return `${child.name} is with you during ${nameThing(during)}`;
  }
  return null;
}

/** "Tell the salon that the haircut moves to 10:05": the salon may have nobody then. On a day of your own you ask them. */
export function askFirst(day: Day, says: string): string | null {
  // In its planner's own words, and those are a question.
  if (day.friend && /^Tell [^“]+: “[^”]*\?/.test(says)) return says.replace(/^Tell/, "Ask");
  const [, who, what, hours] =
    /^Tell (.+?) that (.+?) moves? ((?:from [^,]+? )?to [^,]+)\.$/.exec(says) ?? [];
  return day.friend && who
    ? `Ask ${who} if ${what === "it" ? "your appointment" : what} can move ${hours}.`
    : null;
}

/** What the clock still finds in the best of them, and what is no more than a way that nobody has measured. */
export const fallsShort = (real: Day, day: Day): boolean =>
  !!wayIn(real, day)?.fine?.some((one) => !one.startsWith("travel"));

/** What a plan on a day of your own leaves open: how long the road takes, or who has to agree. Every plan says it, not only the best. */
export const checkFirst = (real: Day, day: Day): string | null =>
  fallsShort(real, day) ? null : (wayIn(real, day)?.open ?? null);

/** Who does something now that was not theirs before. */
function helpersIn(real: Day, day: Day): { to: string }[] {
  const was = new Map(real.things.map((one) => [one.key, one.doer]));
  return day.things
    .filter(
      ({ key, doer, state }) => state === "on" && doer !== null && doer !== "you" && was.get(key) !== doer,
    )
    .map(({ doer }) => ({ to: doer! }));
}

/** What a planner did when its day is not what its name promises. */
const INSTEAD: Partial<Record<TemperKey, (m: Measure) => string>> = {
  ask: () => "No help needed",
  keep: ({ later, dropped }) => {
    const gone = later + dropped;
    if (!gone) return "Hand over the big one";
    const things = `${count(gone).toLowerCase()} ${gone > 1 ? "things" : "thing"}`;
    return dropped ? `Let ${things} go` : `Let ${things} wait`;
  },
  big: () => "The big one gives way",
  home: () => "You still go out",
  room: () => "A tight fit",
  evening: ({ endsAt }) => `Done by ${clock(endsAt)}`,
  people: () => "Somebody has to wait",
};

/**
 * On a day of your own nobody has to act a part, so the best way out of "Keep every promise" may put lunch off. Its name
 * then says what the plan really does, counted in its day.
 */
export function planName(
  real: Day,
  day: Day,
  { key, name, letters }: Pick<Plan, "key" | "name" | "letters">,
) {
  const temper = real.friend && TEMPERS.find((one) => one.key === key);
  if (!temper) return name;
  if (key === "ask" && (letters.some((l) => l.asks) || helpersIn(real, day).length)) return name;
  const m = measure(real, day);
  return key !== "ask" && temper.keeps(m) ? name : (INSTEAD[temper.key]?.(m) ?? name);
}

/** On a day of your own, when no message asks anybody: "nobody" is only said when it is true. */
function whoHears(real: Day, day: Day, { letters }: Plan): Reason {
  const helps = helpersIn(real, day);
  if (helps.length)
    return { label: "Works if", says: `${upper(list([...new Set(named(day, helps))]))} can do it` };
  const yours = tellsOf(real, day);
  if (yours) return { label: "First", says: yours };
  if (letters.length) return { label: "Tells", says: upper(list(named(day, letters))) };
  return { label: "Asks", says: wayIn(real, day)?.open ? "" : "Nobody" };
}

/** "Get the keys and take the delivery": what they typed begins with a big letter, and only a name keeps it. */
const inLineOf = ({ people }: Day, says: string) =>
  people.some(({ name }) => says.startsWith(name)) ? says : says[0]!.toLowerCase() + says.slice(1);

/** "The movers", and not "the boss". */
const areMany = (name: string) => /^the .*[^s]s$/i.test(name);

/** Only move colliding labels. Each group stays centred over its real times. */
export function captions({ land, stops }: Model) {
  const vertical = !!land.angle;
  const gap = vertical ? 48 : Math.min(130, (land.w - 14) / Math.max(1, stops.length));
  const min = vertical ? 16 : gap * 0.5;
  const max = land.w - min;
  const labels = stops.map((pin) => {
    const { x, y } = place(land, pin.pos, pin.depth);
    return { x, y, pin, pos: vertical ? y - pin.height * 0.39 : x };
  });
  const groups: { from: number; count: number; mean: number }[] = [];
  labels.forEach((s, i) => {
    let b = { from: i, count: 1, mean: s.pos - i * gap };
    while (groups.length && groups.at(-1)!.mean > b.mean) {
      const a = groups.pop()!;
      b = {
        from: a.from,
        count: a.count + b.count,
        mean: (a.mean * a.count + b.mean * b.count) / (a.count + b.count),
      };
    }
    groups.push(b);
  });
  for (const b of groups)
    for (let i = b.from; i < b.from + b.count; i++)
      labels[i]!.pos = clamp(b.mean, min, max - (labels.length - 1) * gap) + i * gap;
  return { gap, labels };
}
