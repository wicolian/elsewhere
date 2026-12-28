import { callsSaid, isTold } from "./friend/tells.ts";
import { expectedBy, isStartAgreed, needsMoreTime, readyAt } from "./due.ts";
import { isNamedIn } from "./fixed.ts";
import { cameFrom, originOf } from "./parts.ts";
import { isAhead } from "./problems.ts";
import { isDeskWork, kindOf } from "./kinds.ts";
import { isLaterOne, laterOne, whoRunsIt } from "./rebook.ts";
import { forChild } from "./school-run.ts";
import { HOME } from "./types.ts";
import type { Day, Thing } from "./types.ts";
import { agree, clock, doesThing, doThing, isAction, nameOf, nameThing, personOf, whoIn } from "./words.ts";

/** Somebody who is not in the day, so there is no letter for them. You tell them yourself, or ask them: the airline has your next flight. */
export type ToTell = { who: string; thing: string; says: string };

/** What a change means to somebody who is waiting for you there. */
type Matters = "gone" | "time" | "place" | "hands" | "early" | "find";
const ALL: Matters[] = ["gone", "time", "place", "hands", "early"];
/** The dentist minds when nobody comes. Who brings the child is all the same to them. */
const VISIT: Matters[] = ["gone", "time", "place"];

/** Who is waiting, from the name of the thing. The first one that fits. `the $1` is the word that was found. */
const WAITING: [RegExp, string, Matters[]][] = [
  [/\b(client|customer)s?\b/i, "the $1", ALL],
  [
    /\b(?:barber|hairdresser|florist|mechanic|plumber|electrician|gardener|cleaner|builder|photographer|baker) work$/i,
    "your customers",
    ALL,
  ],
  [/\b(boss|manager)\b/i, "your $1", ALL],
  [/\bshift\b|^(?:open|close) (?:the|up)\b|\b(?:lunch|dinner) (?:service|rush)\b/i, "your boss", ALL],
  [/^teach(?:ing)?\b|\boffice hours\b/i, "your students", ALL],
  [/^(?:go to |going to )?work(?:ing)?$|^office$/i, "whoever you work with", ALL],
  [/\binterview\b/i, "whoever the interview is with", ALL],
  [/\bdate night\b|^(?:a )?date$/i, "your date", ["gone", "time", "place"]],
  [/\bteam (?:breakfast|lunch|dinner|drinks)\b/i, "the team", ["gone", "time", "place"]],
  [
    /\b(plumber|electrician|handyman|nurse|health visitor|gas man|engineer|supplier|photographer|accountant|solicitor|lawyer|caterer|florist)\b/i,
    "the $1",
    ["gone", "time"],
  ],
  [
    /\b(dentist|orthodontist|hygienist|doctor|gp|physio|therapist|optician|dermatologist|midwife|vet|hairdresser|barber|garage|mechanic|kennel|dog sitter|cat sitter|childminder)\b/i,
    "the $1",
    VISIT,
  ],
  [/\b(?:hair|haircut|nails|massage|facial)\b/i, "the salon", VISIT],
  [
    /\b(?:surgery|operation|scan|mri|blood test|check.?up|vaccination|jab|chemo|dialysis)\b/i,
    "the clinic",
    VISIT,
  ],
  [/\bviewing\b/i, "the agent", ["gone", "time"]],
  [/\b(?:exam|driving test)\b/i, "the exams office", ["gone"]],
  [/\b(?:lesson|tutoring|tutorial)s?\b/i, "the teacher", ["gone", "time", "place"]],
  [
    /\b(?:rehearsal|band practice|choir|match|football|soccer|cricket|basketball|rugby|hockey|volleyball)\b/i,
    "the others",
    ["gone", "time", "early"],
  ],
  [/\b(?:tennis|padel|badminton|squash)\b/i, "whoever you play with", ["gone", "time", "early"]],
  [/\b(?:wedding|party|christening|ceremony|reception)\b/i, "the hosts", ["gone"]],
];
/** "The pitch to the client with Maya" and "demo with Raj": those two are on your side, and the client still has to hear. */
const IS_ANOTHER = /\b(?:to|for) (?:the|a|an|my|our) |\b(?:pitch|demo|presentation)\b/i,
  IS_SOMEBODY =
    /^(?:client|customer|boss|manager|supplier|photographer|accountant|solicitor|lawyer|caterer|florist)$/i;
const FETCH = /\b(?:pick.?up|collect\w*|fetch\w*|get(?:ting)?|from)\b/i;

const isDesk = (day: Day, key: string) => personOf(day, key)?.role === "desk";
const isKnown = (day: Day, key: string) => key !== "you" && personOf(day, key)?.role !== "child";

type Waiting = { who: string; minds: Matters[] };
function waitingFor(day: Day, thing: Thing): Waiting | null {
  if (forChild(day, thing) === "run") {
    // Nurseries hand a child only to somebody they were told about.
    const place =
      /\b(?:pre-?school|nursery|kindergarten|kita|day ?care|cr[eè]che|child ?minder|playgroup|camp)\b/i
        .exec(thing.title)?.[0]
        .toLowerCase();
    return FETCH.test(thing.title) && thing.place === "school"
      ? { who: `the ${place ?? "school"}`, minds: ["hands"] }
      : null;
  }
  const known = thing.with.filter((p) => isKnown(day, p));
  for (const [title, who, minds] of WAITING) {
    const found = title.exec(thing.title);
    if (!found) continue;
    const them = who.replace("$1", found[1]?.toLowerCase() ?? "");
    const word = them.split(" ").at(-1)!;
    // They are in the day, so they get a letter.
    const isReached =
      known.some((p) => isDesk(day, p) || nameOf(day, p).toLowerCase().includes(word)) ||
      isNameOf(day, thing, known, word);
    return isReached || (known.length && /^(?:the others|the team|your date|whoever)/.test(them))
      ? null
      : { who: them, minds };
  }
  if (
    known.length ||
    !(thing.place === "work" || thing.place === "online") ||
    isDeskWork(thing.title) ||
    kindOf(thing.title)?.place === "food" ||
    (isAction(thing.title) && !/^(?:meet|call|teach)/i.test(thing.title))
  )
    return null;
  return {
    who: /\bcall\b/i.test(thing.title) ? "whoever the call is with" : `the others in ${nameThing(thing)}`,
    minds: ALL,
  };
}

/** In "client call with Bruno" the client is Bruno, and Bruno gets a letter. */
function isNameOf(day: Day, thing: Thing, known: string[], word: string): boolean {
  const [who, ...more] = known;
  return (
    who !== undefined &&
    !more.length &&
    IS_SOMEBODY.test(word) &&
    !IS_ANOTHER.test(thing.title) &&
    isNamedIn(thing, personOf(day, who)!)
  );
}

type Unheard = Waiting & { was: Thing; news: { now: Thing; what: Matters }[] };
/** One for every thing that somebody outside the day has to hear of. The planner counts these for thousands of days, so the words come later. */
export function unheard(before: Day, after: Day): Unheard[] {
  const old = new Map(before.things.map((t) => [t.key, t])),
    found = new Map<Thing, Unheard>();
  for (const now of after.things) {
    const was = old.get(now.key) ?? cameFrom(before, now);
    if (!was || was === now || was.state !== "on" || !isAhead(before, was)) continue;
    // The one that was cancelled is nobody's any more. The next one has to be found first. Whoever is in the day gets a letter.
    if (isLaterOne(was, now)) {
      if (!was.with.some((p) => isDesk(before, p)))
        found.set(was, { who: whoRunsIt(was), minds: ["find"], was, news: [{ now, what: "find" }] });
      continue;
    }
    const waiting = found.get(was) ?? waitingFor(before, was);
    if (!waiting) continue;
    const news = changesIn(after, was, now, !old.has(now.key))
      .filter((what) => waiting.minds.includes(what))
      .map((what) => ({ now, what }));
    if (news.length) found.set(was, { ...waiting, was, news: [...(found.get(was)?.news ?? []), ...news] });
  }
  return [...found.values()];
}

/** Everything that is different about a thing. Dad can bring Leo instead of you, and at another time. */
function changesIn(after: Day, was: Thing, now: Thing, isPart: boolean): Matters[] {
  if (now.state !== "on") return ["gone"];
  const isCut =
    isPart ||
    after.things.some((t) => t !== now && originOf(t.key) === originOf(was.key) && t.start >= now.end);
  // By four is by four, whenever you do it.
  const isMoved = !isPart && now.start !== was.start && (!was.due || needsMoreTime(was, now));
  return [
    ...(now.doer !== was.doer ? ["hands" as const] : []),
    ...(isMoved ? ["time" as const] : []),
    ...(!isPart && now.where !== was.where ? ["place" as const] : []),
    ...(!isMoved && !isCut && !was.due && now.end < was.end ? ["early" as const] : []),
  ];
}

/** Whom you still have to tell yourself, and about what: one sentence for a person and a thing. Together with the letters that is everybody who has to hear of a plan. */
export const toTell = (before: Day, after: Day): ToTell[] => [
  ...callsSaid(before, after),
  ...unheard(before, after)
    // Whoever thought of the plan has words for them, or says themselves that nobody comes. Another hour is a question all the same.
    .filter(
      ({ was, who, news }) =>
        !news.some(({ now }) => isTold(after, was, now) && !isForgotten(after, was, who, news)),
    )
    .map((one) => ({
      who: one.who,
      thing: one.news[0]!.now.key,
      says: one.news[0]!.what === "find" ? lookFor(one) : tell(before, after, one),
    })),
];

/**
 * The client gets another hour, and the plan has a message for nobody about it. One for the salon does not count: whoever it is
 * for, or what it is about, has to be in it.
 */
function isForgotten(after: Day, was: Thing, who: string, news: Unheard["news"]): boolean {
  if (
    !news.some(({ what }) => what === "time") ||
    news.some(({ now }) => now.tells?.some(({ to }) => to !== null))
  )
    return false;
  const its = new Set(longWords(`${who} ${was.title}`));
  return !after.things.some(({ tells }) =>
    tells?.some(
      ({ to, name, text }) => to === null && longWords(`${name} ${text}`).some((word) => its.has(word)),
    ),
  );
}
const longWords = (text: string): string[] =>
  (text.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter(
    (word) => !/^(?:the|your|with|whoever|others|for|and)$/.test(word),
  );

/** Nobody knows yet whether there is one at that time. */
const lookFor = ({ was, news }: Unheard) =>
  `Look for ${laterOne(was)}. This plan needs one at about ${clock(news[0]!.now.start)}.`;

function tell(before: Day, after: Day, { who, was, news }: Unheard): string {
  const [they, them] = agree(was, "is") === "are" ? ["they", "them"] : ["it", "it"];
  // "Tell the others in the meeting that it moves", and the client knows that it is about the client.
  const name = who.endsWith(nameThing(was))
    ? null
    : nameThing({ title: was.title.replace(/^(?:client|customer) (?=\S)/i, "") });
  const parts = news.map(({ now, what }, i) => {
    const does = (verb: string) => `${(!i && name) || they} ${agree(was, verb)}`,
      it = (!i && name) || them;
    switch (what) {
      case "gone":
        return now.state === "later"
          ? `${does("has")} to wait for another day`
          : `you can't ${!i && name && doThing(was) ? doThing(was)!.replace(/^teach the /, "teach your ") : `make ${it}`} today`;
      case "time":
        if (was.due)
          return `${does("is")} done by ${clock(readyAt(now))} and not by ${clock(expectedBy(was))}`;
        return `${does("moves")} ${isStartAgreed(was) ? `from ${clock(was.start)} ` : ""}to ${clock(now.start)}`;
      case "place":
        return `${does("is")} ${now.where === HOME ? "at your home" : now.place === "online" ? "online" : `at ${now.where}`} now`;
      case "hands":
        return `${doesThing(after, now)}${after.things.some((t) => t !== now && cameFrom(before, t) === was) ? ` from ${clock(now.start)}` : ""}${was.doer ? ` instead of ${whoIn(before, was.doer)}` : ""}`;
      default:
        return `you leave ${it} at ${clock(now.end)}`;
    }
  });
  return `Tell ${who} that ${parts.join(", and that ")}.`;
}
