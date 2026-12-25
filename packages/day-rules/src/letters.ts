import { kindOf } from "./kinds.ts";
import { literal } from "./literal.ts";
import { news, ASKS } from "./news.ts";
import type { News } from "./news.ts";
import { HOME } from "./types.ts";
import type { Day, Person, Thing } from "./types.ts";
import { actingVerb, takenAlong, childless, clock, doThing, list, nameOf, nameThing, personOf, toMe, without } from "./words.ts";

export type Letter = { to: string; asks: boolean; about: string[]; text: string };

/** What you would text everybody the change touches. One letter a person, never two. */
export function letters(before: Day, after: Day): Letter[] {
  const byPerson = new Map<string, News[]>();
  for (const item of news(before, after)) byPerson.set(item.who, [...(byPerson.get(item.who) ?? []), item]);
  return [...byPerson].map(([to, items]) => ({
    to,
    asks: items.some((n) => ASKS.has(n.kind)),
    about: [...new Set(items.map((n) => n.now.key))],
    text: write(after, personOf(after, to)!, items),
  }));
}

function write(day: Day, to: Person, items: News[]): string {
  const said = sentences(day, to, items).map((s, i) => (i === 0 || !/^(Could|Can) /.test(s) ? s : `And ${s.charAt(0).toLowerCase()}${s.slice(1)}`));
  if (to.role === "desk") return ["Hello.", ...said, "Thank you."].join(" ");
  // Nobody has to tell Priya that her call was moved.
  const isTheirs = items.some((n) => kindOf(n.now.title) !== null && kindOf(n.now.title) === kindOf(day.wrong ?? ""));
  const why = day.wrong && !isTheirs && !day.wrong.includes(to.name) ? toMe(day.wrong) : "My day just changed.";
  const bye = items.some((n) => n.kind === "take") ? "It would save my day." : items.some((n) => ASKS.has(n.kind)) ? "Let me know." : "Sorry for the short notice.";
  return [`Hi ${to.name}.`, why, ...said, bye].join(" ");
}

/** What you ask for comes first. Two parts of one thing are one question. */
function sentences(day: Day, to: Person, items: News[]): string[] {
  const takes = items.filter((n) => n.kind === "take");
  const titles = new Set(takes.map((n) => n.now.title));
  return [
    ...[...titles].map((title) => take(day, takes.filter((n) => n.now.title === title).map((n) => n.now))),
    ...new Set(items.filter((n) => n.kind !== "take").map((n) => sentence(day, to, n))),
  ];
}

const when = (thing: Thing) => (thing.end - thing.start >= 90 ? `from ${clock(thing.start)} to ${clock(thing.end)}` : `at ${clock(thing.start)}`);

function take(day: Day, parts: Thing[]): string {
  const thing = parts[0]!;
  const times = list(parts.map((p) => (parts.length > 1 || p.light ? `from ${clock(p.start)} to ${clock(p.end)}` : when(p))));
  const child = takenAlong(day, thing);
  const place = thing.where === HOME ? " at home" : "";
  if (doThing(thing)) return `Could you ${doThing(thing)}${place} ${times}?`;
  if (child) return `Could you take ${child.name} to ${nameThing({ title: childless(thing.title, child) })} ${times}?`;
  const verb = actingVerb(day, thing);
  return verb === "be" ? `Could you be home for ${nameThing(thing)} ${times}?` : `Could you ${verb} ${nameThing(thing)}${place} ${times} for me?`;
}

/** What you do, said to somebody who may be in it: "pick you up from the station". */
const toThem = (to: Person, thing: Thing): string =>
  doThing(thing)!
    .replace(new RegExp(`^(pick|drop) (up|off) ${literal(to.name)}(?![\\p{L}\\p{N}])`, "iu"), "$1 you $2")
    .replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal(to.name)}(?!['’\\p{L}\\p{N}])`, "iu"), "you");

/** What somebody no longer has to do: "look after Leo", "take Leo to swimming", "do the pitch", "be home for the plumber". */
function released(day: Day, to: Person, thing: Thing): string {
  const child = takenAlong(day, thing), verb = actingVerb(day, { ...thing, doer: to.key });
  if (doThing(thing)) return toThem(to, thing);
  if (child) return `take ${child.name} to ${nameThing({ title: childless(thing.title, child) })}`;
  return `${verb === "be" ? "be home for" : verb} ${theirs(to, thing)}`;
}

/** The thing as this person knows it: your lunch with Dad is just lunch to Dad, and dinner for Jo is Jo's own. */
function theirs(to: Person, thing: Thing): string {
  if (to.role === "desk" && thing.title.toLowerCase() === to.name.toLowerCase().replace(/^the /, "")) return "my appointment";
  const short = without(thing.title, to.name);
  if (short !== thing.title) return / for /i.test(thing.title.slice(short.length)) ? `your ${nameThing({ title: short }).replace(/^the /, "")}` : nameThing({ title: short });
  return nameThing(thing).replace(`${to.name}'s`, "your");
}

function sentence(day: Day, to: Person, { kind, was, now }: News): string {
  const it = theirs(to, now), then = clock((was ?? now).start), desk = to.role === "desk";
  switch (kind) {
    case "later": return desk ? `I can't make ${it} at ${then} today. What other day do you have?` : `Can we do ${it} another day?`;
    case "back": return `${it.charAt(0).toUpperCase()}${it.slice(1)} is back on, at ${clock(now.start)}. Can you still make it?`;
    case "off":
      if (!desk) return doThing(now) ? `I can't ${toThem(to, now)} today.` : `I can't make ${it} today.`;
      return `${(was ?? now).place === "food" ? `We can't come at ${then} today, please cancel our table.` : `I have to cancel ${it} at ${then} today.`} Sorry for the short notice.`;
    case "handed": {
      const who = nameOf(day, now.doer);
      return `${who === "you" ? "I" : who} will ${doThing(now) ? toThem(to, now) : `do ${it}`} instead of ${was!.doer === "you" ? "me" : nameOf(day, was!.doer)}.`;
    }
    case "released": return `You don't need to ${released(day, to, now)} any more. ${now.doer === "you" ? "I" : nameOf(day, now.doer)} will.`;
    case "short": return `I have to leave ${it} at ${clock(now.end)}.`;
    default: {
      const newTime = now.start !== was!.start;
      if (now.where !== was!.where) {
        const place = now.where === HOME ? "at home" : now.place === "online" ? "online" : `at ${now.where}`;
        return `Can we ${now.where === HOME ? "have" : "do"} ${it} ${place} instead${newTime ? `, at ${clock(now.start)} and not at ${then}` : ""}?`;
      }
      return desk ? `Could I come at ${clock(now.start)} instead of ${then} today?` : `Can we move ${it} from ${then} to ${clock(now.start)}?`;
    }
  }
}
