import { cameFrom, originOf } from "./parts.ts";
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
  [/^(?:go to |going to )?work(?:ing)?$|^office$/i, "whoever you work with", ALL],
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
const ALONE = /\b(?:emails?|report|deadline|marking|grading|admin|paperwork|invoices?|accounts|bookkeeping|essay|slides|focus|writing|coding|prep(?:are|aration)?|planning)\b/i;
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

type Unheard = Waiting & { was: Thing; news: { now: Thing; what: Matters }[] };
/** One for every thing that somebody outside the day has to hear of. The planner counts these for thousands of days, so the words come later. */
export function unheard(before: Day, after: Day): Unheard[] {
  const old = new Map(before.things.map((t) => [t.key, t])), found = new Map<Thing, Unheard>();
  for (const now of after.things) {
    const was = old.get(now.key) ?? cameFrom(before, now);
    if (!was || was === now || was.state !== "on" || !isAhead(before, was)) continue;
    const waiting = found.get(was) ?? waitingFor(before, was);
    if (!waiting) continue;
    const news = changesIn(after, was, now, !old.has(now.key)).filter((what) => waiting.minds.includes(what)).map((what) => ({ now, what }));
    if (news.length) found.set(was, { ...waiting, was, news: [...(found.get(was)?.news ?? []), ...news] });
  }
  return [...found.values()];
}

/** Everything that is different about a thing. Dad can bring Leo instead of you, and at another time. */
function changesIn(after: Day, was: Thing, now: Thing, isPart: boolean): Matters[] {
  if (now.state !== "on") return ["gone"];
  const isCut = isPart || after.things.some((t) => t !== now && originOf(t.key) === originOf(was.key) && t.start >= now.end);
  const isMoved = !isPart && now.start !== was.start;
  return [
    ...(now.doer !== was.doer ? ["hands" as const] : []),
    ...(isMoved ? ["time" as const] : []),
    ...(!isPart && now.where !== was.where ? ["place" as const] : []),
    ...(!isMoved && !isCut && now.end < was.end ? ["early" as const] : []),
  ];
}

/** Whom you still have to tell yourself, and about what: one sentence for a person and a thing. Together with the letters that is everybody who has to hear of a plan. */
export function toTell(before: Day, after: Day): ToTell[] {
  return unheard(before, after).map(({ who, was, news }) => {
    // "Tell the others in the meeting that it moves", and the client knows that it is about the client.
    const name = who.endsWith(nameThing(was)) ? "it" : nameThing({ title: was.title.replace(/^(?:client|customer) (?=\S)/i, "") });
    const parts = news.map(({ now, what }, i) => {
      const it = i ? "it" : name;
      switch (what) {
        case "gone": return now.state === "later" ? `${it} has to wait for another day` : `you can't make ${it} today`;
        case "time": return `${it} moves from ${clock(was.start)} to ${clock(now.start)}`;
        case "place": return `${it} is ${now.where === HOME ? "at your home" : now.place === "online" ? "online" : `at ${now.where}`} now`;
        case "hands": return `${doesThing(after, now)}${after.things.some((t) => t !== now && cameFrom(before, t) === was) ? ` from ${clock(now.start)}` : ""}${was.doer ? ` instead of ${whoIn(before, was.doer)}` : ""}`;
        case "early": return `you leave ${it} at ${clock(now.end)}`;
      }
    });
    return { who, thing: news[0]!.now.key, says: `Tell ${who} that ${parts.join(", and that ")}.` };
  });
}
