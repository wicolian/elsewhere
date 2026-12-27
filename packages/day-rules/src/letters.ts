import { isTold, lettersSaid } from "./friend/tells.ts";
import { causeOf, FELL_APART } from "./cause.ts";
import { expectedBy, isStartAgreed, isWaitingFor, readyAt } from "./due.ts";
import { kindOf } from "./kinds.ts";
import { literal } from "./literal.ts";
import { needsAnswer, news } from "./news.ts";
import type { News } from "./news.ts";
import { originOf } from "./parts.ts";
import { inThing } from "./problems.ts";
import { isLaterOne, laterOne } from "./rebook.ts";
import { isOnlyThen } from "./read/sounds.ts";
import { reason } from "./reason.ts";
import { HOME } from "./types.ts";
import type { Day, Person, Thing } from "./types.ts";
import {
  actingVerb,
  atThing,
  childless,
  clock,
  doThing,
  inside,
  list,
  nameThing,
  ofTheirs,
  personOf,
  takenAlong,
  upper,
  whoIn,
  without,
} from "./words.ts";

export type Letter = { to: string; asks: boolean; about: string[]; text: string };

/** `why` is the reason you give everybody. Without it each of them hears what broke the thing they are in. `noes` said no before this, and get a thank you. */
export type Said = { why?: string | null; noes?: readonly string[] };

/** What you would text everybody the change touches. One letter a person, never two. */
export function letters(before: Day, after: Day, { why, noes = [] }: Said = {}): Letter[] {
  const byPerson = new Map<string, News[]>(),
    said = lettersSaid(before, after),
    old = new Map(before.things.map((one) => [one.key, one]));
  for (const item of news(before, after))
    // Whoever thought of the plan has said to whom it matters.
    if (!isTold(after, old.get(item.now.key), item.now) && !said.some(({ to }) => to === item.who))
      byPerson.set(item.who, [...(byPerson.get(item.who) ?? []), item]);
  const byRules = [...byPerson].map(([to, items]) => ({
    to,
    asks: items.some((n) => needsYes(n, personOf(after, to)!)),
    about: [...new Set(items.map((n) => n.now.key))],
    text: write(
      after,
      personOf(after, to)!,
      items,
      noes.includes(to),
      why !== undefined || after.wrong === null
        ? [why ?? after.wrong].flatMap((one) => one ?? [])
        : causeOf(
            before,
            after.wrong,
            items.map(({ was, now }) => was ?? now),
          ),
    ),
  }));
  return [...said, ...byRules];
}

/** Whoever has just said that they can't is not asked whether you may leave something for another day. They only hear it. */
const needsYes = (one: News, to: Person) => needsAnswer(one) && !(one.kind === "later" && to.saidNo);

/** You know it because they told you. */
const CANT = /\bcan(?:['’]?t|not)\b|\bnot coming\b|\bcancel/i,
  THANKS = "Thank you for telling me.",
  CHANGED = "My day just changed.";

/** `causes`: empty when nothing went wrong, and null when nobody can tell which of the troubles it was. */
function write(day: Day, to: Person, items: News[], saidNo: boolean, causes: string[] | null): string {
  const said = sentences(day, to, items)
    .map((s) => ofTheirs(s, to.name, "your"))
    .map((s, i) =>
      i === 0 || !/^(Could|Can) /.test(s) ? s : `And ${s.charAt(0).toLowerCase()}${s.slice(1)}`,
    );
  if (to.role === "desk") return ["Hello.", ...said, "Thank you."].join(" ");
  // Nobody has to tell Priya that her call was moved.
  const isTheirs = (wrong: string) =>
    items.some(
      (n) => n.kind !== "take" && kindOf(n.now.title) !== null && kindOf(n.now.title) === kindOf(wrong),
    );
  const whyOf = (wrong: string) =>
    wrong.includes(to.name) && isOnlyThen(wrong)
      ? THANKS
      : isTheirs(wrong)
        ? CHANGED
        : !wrong.includes(to.name)
          ? reason(day, to, wrong)
          : CANT.test(wrong)
            ? THANKS
            : CHANGED;
  const why = !causes ? FELL_APART : [...new Set(causes.map(whyOf))].join(" ") || CHANGED;
  // It is the favour that would save the day, and not that somebody can't make lunch.
  const isLastAsked = said.at(-1)?.endsWith("?");
  const bye = items.some((n) => isLastAsked && (n.kind === "take" || n.kind === "drive"))
    ? "It would save my day."
    : items.some((n) => needsYes(n, to))
      ? "Let me know."
      : "Sorry for the short notice.";
  // Nobody writes "Hi Your boss".
  const hello = inside(to.name) === to.name ? `Hi ${to.name}.` : "Hi.";
  return [hello, saidNo ? THANKS : why, ...said, bye].join(" ");
}

/** What you ask for comes first. Two parts of one thing are one question. */
function sentences(day: Day, to: Person, items: News[]): string[] {
  const takes = items.filter((n) => n.kind === "take");
  const titles = new Set(takes.map((n) => n.now.title));
  return [
    ...[...titles].map((title) =>
      take(
        day,
        to,
        takes.filter((n) => n.now.title === title).map((n) => n.now),
      ),
    ),
    ...new Set(
      items
        .filter((n) => n.kind !== "take" && !(n.kind === "handed" && isSaid(to, n, items)))
        .map((n, _, all) => together(day, to, n, all)),
    ),
  ];
}
/** What two others do now, one after the other, is one sentence: "I will, and Jo from 12:50 pm." */
function together(day: Day, to: Person, news: News, all: News[]): string {
  const { kind, was, now } = news;
  if (kind !== "released" && kind !== "handed") return sentence(day, to, news);
  const parts = all
      .filter((n) => n.kind === kind && n.was === was && n.now.title === now.title)
      .sort((a, b) => a.now.start - b.now.start),
    [first, ...rest] = parts.filter((n, i) => n.now.doer !== parts[i - 1]?.now.doer);
  const more = rest.map(
    ({ now: { doer, start } }) => `${doer === "you" ? "I" : whoIn(day, doer)} from ${clock(start)}`,
  );
  const says = sentence(day, to, first!);
  return more.length ? `${says.replace(/\.$/, "")}, ${more.length < 2 ? "and " : ""}${list(more)}.` : says;
}
/** "Could Dad come at 3 pm instead of me at 10 am?" says who comes as well. */
const isSaid = (to: Person, { now }: News, items: News[]) =>
  to.role === "desk" &&
  !isVisit(to, now) &&
  items.some((n) => n.kind === "move" && n.now === now && now.where === n.was!.where);

const when = (thing: Thing) =>
  thing.end - thing.start >= 90
    ? `from ${clock(thing.start)} to ${clock(thing.end)}`
    : `at ${clock(thing.start)}`;

/** From 3:30 to 5:30 and from 5:30 to 6 is from 3:30 to 6. */
const joined = (parts: Thing[]): Thing[] =>
  parts
    .toSorted((a, b) => a.start - b.start)
    .reduce<Thing[]>((all, part) => {
      const last = all.at(-1);
      return last && last.end >= part.start && last.where === part.where
        ? [...all.slice(0, -1), { ...last, end: Math.max(last.end, part.end) }]
        : [...all, part];
    }, []);

function take(day: Day, to: Person, all: Thing[]): string {
  const parts = joined(all),
    thing = parts[0]!;
  const times = list(
    parts.map((p) =>
      // By when is all that anybody set. The hour we put it at is up to whoever does it.
      parts.length === 1 && p.due && !p.due.begins
        ? `by ${clock(expectedBy(p))}`
        : parts.length > 1 || p.light
          ? `from ${clock(p.start)} to ${clock(p.end)}`
          : when(p),
    ),
  );
  const child = takenAlong(day, thing);
  const place = thing.where === HOME ? " at home" : "";
  const own = { title: without(thing.title, to.name) };
  if (doThing(thing)) return `Could you ${doThing(own)}${place} ${times}?`;
  if (child)
    return `Could you take ${inside(child.name)} to ${nameThing({ title: childless(thing.title, child) })} ${times}?`;
  const verb = actingVerb(day, thing);
  return verb === "be"
    ? `Could you be home for ${nameThing(thing)} ${times}?`
    : `Could you ${verb} ${nameThing(thing)}${place} ${times} for me?`;
}

/** What you do, said to somebody who may be in it: "pick you up from the station". */
const toThem = (to: Person, thing: Thing): string =>
  doThing(thing)!
    // "Drop the car at the garage", said to the garage
    .replace(new RegExp(` at ${literal(to.name)}$`, "iu"), " with you")
    .replace(new RegExp(`^(pick|drop) (up|off) ${literal(to.name)}(?![\\p{L}\\p{N}])`, "iu"), "$1 you $2")
    .replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal(to.name)}(?!['’\\p{L}\\p{N}])`, "iu"), "you");

/** "Can I take you to the hospital", "Can we cook dinner", "Can you pick up Leo". */
function canWe(day: Day, to: Person, thing: Thing): string {
  const ours = { ...thing, title: without(thing.title, to.name) },
    said = toThem(to, ours);
  const who =
    thing.doer === to.key
      ? "you"
      : said === doThing(ours)
        ? "we"
        : thing.doer === "you"
          ? "I"
          : whoIn(day, thing.doer);
  return `Can ${who} ${said}`;
}

/** What somebody no longer has to do: "look after Leo", "take Leo to swimming", "do the pitch", "be home for the plumber". */
function released(day: Day, to: Person, thing: Thing): string {
  const child = takenAlong(day, thing),
    verb = actingVerb(day, { ...thing, doer: to.key });
  if (doThing(thing)) return toThem(to, thing);
  if (child) return `take ${inside(child.name)} to ${nameThing({ title: childless(thing.title, child) })}`;
  return `${verb === "be" ? "be home for" : verb} ${theirs(to, thing)}`;
}

/** Jo takes the afternoon, and Dad still has the morning. He is not to go home. */
const hasTheRest = (day: Day, to: Person, thing: Thing): boolean =>
  day.things.some(
    (t) => t !== thing && t.state === "on" && originOf(t.key) === originOf(thing.key) && inThing(t, to.key),
  );

/** They come to you: the plumber, or the health visitor. */
const isVisit = (to: Person, thing: Thing) =>
  to.role === "desk" && thing.place === "home" && thing.where === HOME;

/** The thing as this person knows it: your lunch with Dad is just lunch to Dad, and dinner for Jo is Jo's own. */
function theirs(to: Person, thing: Thing): string {
  if (isVisit(to, thing)) return "your visit";
  if (to.role === "desk" && thing.title.toLowerCase() === to.name.toLowerCase().replace(/^the /, ""))
    return "my appointment";
  const short = without(thing.title, to.name);
  if (short !== thing.title)
    return / for /i.test(thing.title.slice(short.length))
      ? `your ${nameThing({ title: short }).replace(/^the /, "")}`
      : nameThing({ title: short });
  return nameThing(thing).replace(`${to.name}'s`, "your");
}

/** What Vilma hears about the report she wants by four: four, and by when she gets it instead. */
function aboutDue(day: Day, to: Person, kind: "move" | "later" | "off", was: Thing, now: Thing): string {
  const who = now.doer === "you" ? "I" : whoIn(day, now.doer),
    does = doThing(now)
      ? toThem(to, { ...now, title: without(now.title, to.name) })
      : `finish ${theirs(to, now)}`,
    by = `by ${clock(expectedBy(was))}`;
  if (kind === "off") return `${upper(who)} can't ${does} ${by} today.`;
  if (kind === "later") return `Can ${who} ${does} another day instead of ${by} today?`;
  return `Can ${who} ${does} by ${clock(readyAt(now))} instead of ${by}?`;
}

function sentence(day: Day, to: Person, { kind, was, now }: News): string {
  if (was?.due && isWaitingFor(was, to.key) && (kind === "move" || kind === "later" || kind === "off"))
    return aboutDue(day, to, kind, was, now);
  const it = theirs(to, now),
    desk = to.role === "desk",
    // An hour that only we thought of is news to them, so nobody is told that it changes.
    isAgreed = isStartAgreed(was ?? now),
    then = clock((was ?? now).start),
    atThen = isAgreed ? ` at ${then}` : "",
    insteadOfThen = isAgreed ? ` instead of ${then}` : "";
  if (isVisit(to, was ?? now))
    switch (kind) {
      case "later":
        return `I can't be home${atThen} today. What other day can you come?`;
      case "handed":
        return `${upper(whoIn(day, now.doer))} will be home for you instead of ${was!.doer === "you" ? "me" : whoIn(day, was!.doer)}.`.replace(
          /^You will/,
          "I will",
        );
      case "short":
        return `I can only be home until ${clock(now.end)}.`;
      case "move":
        if (now.where === was!.where) return `Could you come at ${clock(now.start)}${insteadOfThen} today?`;
    }
  const can = !desk && doThing(now) ? canWe(day, to, now) : null;
  switch (kind) {
    case "later":
      if (!desk && to.saidNo) return `Let's do ${doThing(now) ? nameThing(now) : it} another day.`;
      if (can) return `${can} another day?`;
      if (desk && (was ?? now).place === "food")
        return `We can't come${atThen} today. Could we have a table another day?`;
      return desk
        ? `I can't ${doThing(now) ? "come" : `make ${it}`}${atThen} today. What other day do you have?`
        : `Can we do ${it} another day?`;
    case "back":
      return `${it.charAt(0).toUpperCase()}${it.slice(1)} is back on, at ${clock(now.start)}. Can you still make it?`;
    case "off":
      if (!desk) return doThing(now) ? `I can't ${toThem(to, now)} today.` : `I can't make ${it} today.`;
      return `${(was ?? now).place === "food" ? `We can't come${atThen} today, please cancel our table.` : `I have to cancel ${doThing(now) && !isVisit(to, now) ? "our appointment" : it}${atThen} today.`} Sorry for the short notice.`;
    case "handed": {
      const who = whoIn(day, now.doer);
      return `${who === "you" ? "I" : upper(who)} will ${doThing(now) ? toThem(to, now) : `do ${it}`} instead of ${was!.doer === "you" ? "me" : whoIn(day, was!.doer)}.`;
    }
    case "drive": {
      const [who, has] = now.doer === "you" ? ["I", "have"] : [upper(whoIn(day, now.doer)), "has"];
      const goal = doThing(now) ?? `be ${atThing(day, now, now.doer ?? "you")}`;
      return `Could you give ${who === "I" ? "me" : who} a lift? ${who} ${has} to ${goal} at ${clock(now.start)}.`;
    }
    case "released":
      return `You don't need to ${released(day, to, now)} ${hasTheRest(day, to, now) ? `from ${clock(now.start)} to ${clock(now.end)}` : "any more"}. ${now.doer === "you" ? "I" : upper(whoIn(day, now.doer))} will.`;
    case "short":
      if (was?.whole) return `Can we finish ${it} at ${clock(now.end)} instead of ${clock(was.end)}?`;
      return `I have to leave ${it} at ${clock(now.end)}.`;
    default: {
      const newTime = now.start !== was!.start;
      if (isLaterOne(was!, now))
        return desk
          ? `Could you put me on ${laterOne(now)}, at about ${clock(now.start)}?`
          : `Can we take ${laterOne(now)}, at about ${clock(now.start)}?`;
      if (now.where !== was!.where) {
        const place = now.where === HOME ? "at home" : now.place === "online" ? "online" : `at ${now.where}`;
        return `${can ?? `Can we ${now.where === HOME ? "have" : "do"} ${it}`} ${place} instead${newTime ? `, at ${clock(now.start)}${isAgreed ? ` and not at ${then}` : ""}` : ""}?`;
      }
      if (desk && now.doer !== was!.doer)
        return `Could ${now.doer === "you" ? "I" : whoIn(day, now.doer)} come at ${clock(now.start)} instead of ${was!.doer === "you" ? "me" : whoIn(day, was!.doer)}${atThen} today?`;
      return desk
        ? `Could I come at ${clock(now.start)}${insteadOfThen} today?`
        : can
          ? `${can} at ${clock(now.start)}${insteadOfThen}?`
          : `Can we move ${it} ${isAgreed ? `from ${then} ` : ""}to ${clock(now.start)}?`;
    }
  }
}
