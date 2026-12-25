import { cameFrom } from "./parts.ts";
import { isAhead } from "./problems.ts";
import { forChild } from "./school-run.ts";
import { HOME } from "./types.ts";
import type { Day, Thing } from "./types.ts";
import { clock, doesThing, isAction, nameOf, nameThing, personOf, whoIn } from "./words.ts";

/** Somebody who is not in the day, so there is no letter for them. You tell them yourself. */
export type ToTell = { who: string; thing: string; says: string };

/** What a change means to somebody who is waiting for you there. */
type Matters = "gone" | "time" | "place" | "hands" | "early";
const ALL: Matters[] = ["gone", "time", "place", "hands", "early"];
/** The dentist minds when nobody comes. Who brings the child is all the same to them. */
const VISIT: Matters[] = ["gone", "time", "place"];

/** Who is waiting, from the name of the thing. The first one that fits. `the $1` is the word that was found. */
const WAITING: [RegExp, string, Matters[]][] = [
  [/\b(client|customer)s?\b/i, "the $1", ALL],
  [/\b(boss|manager)\b/i, "your $1", ALL],
  [/\bshift\b|^(?:open|close) (?:the|up)\b|\b(?:lunch|dinner) (?:service|rush)\b/i, "your boss", ALL],
  [/\binterview\b/i, "whoever the interview is with", ALL],
  [/\b(plumber|electrician|handyman|nurse|health visitor|gas man|engineer)\b/i, "the $1", ["gone", "time"]],
  [/\b(dentist|orthodontist|hygienist|doctor|gp|physio|therapist|optician|dermatologist|midwife|vet|hairdresser|barber|garage|mechanic|kennel|dog sitter|cat sitter|childminder)\b/i, "the $1", VISIT],
  [/\b(?:haircut|nails|massage|facial)\b/i, "the salon", VISIT],
  [/\b(?:surgery|operation|scan|mri|blood test|check.?up|vaccination|jab|chemo|dialysis)\b/i, "the clinic", VISIT],
  [/\bviewing\b/i, "the agent", ["gone", "time"]],
  [/\b(?:exam|driving test)\b/i, "the exams office", ["gone"]],
  [/\b(?:lesson|tutoring|tutorial)s?\b/i, "the teacher", ["gone", "time", "place"]],
  [/\b(?:rehearsal|band practice|choir|match)\b/i, "the others", ["gone", "time", "early"]],
  [/\b(?:wedding|party|christening|ceremony|reception)\b/i, "the hosts", ["gone"]],
];
/** Work you do alone, at your own desk. */
const ALONE = /\b(?:emails?|report|deadline|marking|grading|admin|paperwork|invoices?|accounts|bookkeeping|essay|slides|focus|writing|coding|prep(?:are|aration)?|planning)\b|^work(?:ing)?\b/i;
const FETCH = /\b(?:pick.?up|collect\w*|fetch\w*|get(?:ting)?|from)\b/i;

const isDesk = (day: Day, key: string) => personOf(day, key)?.role === "desk";
const isKnown = (day: Day, key: string) => key !== "you" && personOf(day, key)?.role !== "child";

type Waiting = { who: string; minds: Matters[] };
function waitingFor(day: Day, thing: Thing): Waiting | null {
  if (forChild(day, thing) === "run") {
    // Nurseries hand a child only to somebody they were told about.
    const place = /\b(?:pre-?school|nursery|kindergarten|kita|day ?care|cr[eè]che|child ?minder|playgroup|camp)\b/i.exec(thing.title)?.[0].toLowerCase();
    return FETCH.test(thing.title) && thing.place === "school" ? { who: `the ${place ?? "school"}`, minds: ["hands"] } : null;
  }
  const known = thing.with.filter((p) => isKnown(day, p));
  for (const [title, who, minds] of WAITING) {
    const found = title.exec(thing.title);
    if (!found) continue;
    const them = who.replace("$1", found[1]?.toLowerCase() ?? "");
    const word = them.split(" ").at(-1)!;
    // They are in the day, so they get a letter.
    const isReached = known.some((p) => isDesk(day, p) || nameOf(day, p).toLowerCase().includes(word));
    return isReached || (them === "the others" && known.length) ? null : { who: them, minds };
  }
  if (known.length || !(thing.place === "work" || thing.place === "online") || ALONE.test(thing.title) || (isAction(thing.title) && !/^(?:meet|call|teach)/i.test(thing.title))) return null;
  return { who: /\bcall\b/i.test(thing.title) ? "whoever the call is with" : `the others in ${nameThing(thing)}`, minds: ALL };
}

type Unheard = Waiting & { was: Thing; now: Thing; what: Matters };
/** The planner counts these for thousands of days, so the words come later. */
export function unheard(before: Day, after: Day): Unheard[] {
  const old = new Map(before.things.map((t) => [t.key, t])), found: Unheard[] = [];
  for (const now of after.things) {
    const was = old.get(now.key) ?? cameFrom(before, now);
    if (!was || was === now || was.state !== "on" || !isAhead(before, was)) continue;
    const isPart = !old.has(now.key), isCut = after.things.some((t) => t !== now && !old.has(t.key) && cameFrom(before, t) === was);
    const what: Matters | null =
      now.state !== "on" ? "gone" : now.doer !== was.doer ? "hands" : isPart ? null : now.start !== was.start ? "time" : now.where !== was.where ? "place" : now.end < was.end && !isCut ? "early" : null;
    const waiting = what && waitingFor(before, was);
    if (waiting && waiting.minds.includes(what)) found.push({ ...waiting, was, now, what });
  }
  return found;
}

/** Whom you still have to tell yourself, and about what. Together with the letters that is everybody who has to hear of a plan. */
export function toTell(before: Day, after: Day): ToTell[] {
  return unheard(before, after).map(({ who, was, now, what }) => {
    // "Tell the others in the meeting that it moves", and the client knows that it is about the client.
    const it = who.endsWith(nameThing(was)) ? "it" : nameThing({ title: was.title.replace(/^(?:client|customer) (?=\S)/i, "") });
    const news = {
      gone: now.state === "later" ? `${it} has to wait for another day` : `you can't make ${it} today`,
      time: `${it} moves from ${clock(was.start)} to ${clock(now.start)}`,
      place: `${it} is ${now.where === HOME ? "at your home" : now.place === "online" ? "online" : `at ${now.where}`} now`,
      hands: `${doesThing(after, now)}${after.things.some((t) => t !== now && cameFrom(before, t) === was) ? ` from ${clock(now.start)}` : ""}${was.doer ? ` instead of ${whoIn(before, was.doer)}` : ""}`,
      early: `you leave ${it} at ${clock(now.end)}`,
    }[what];
    return { who, thing: now.key, says: `Tell ${who} that ${news}.` };
  });
}
