// More than one wish in one message. Each is done by itself, one after the other on a day in memory, and each gets its own
// answer: what was done, or the true reason why not. "Done" is only said when all of it is.
import { agree, changes, clock, doesThing, nameThing, upper, wishesIn, withWishes } from "day-rules";
import type { Change, Day, Thing } from "day-rules";
import { heardIn } from "./heard";
import type { Fresh } from "./heard";
import { NOTHING_ELSE, nothing, SO } from "./job";
import type { Began, Did, Job } from "./job";
import { plainly, split, thingsIn } from "./plain";
import type { Wish } from "./plain";
import { after, low, missing, pullsOf, works } from "./rules";
import type { Offer } from "./rules";
import { handIn, whoIsAsked, whomIn } from "./whom";
import type { Pull } from "../crew";

/** Tries one wish. null: it could not be thought about, so nobody knows. */
export type Try = (job: Job) => Promise<Did | null>;
const OFFERS = 2,
  LEVERS_PER_OFFER = 6,
  /** Times we go through them. One that was in the way of another may be gone by the second time. */
  ROUNDS = 2;

/** What they ask of a whole plan is in `asked`, and whom it may ask in `whom`. */
export function jobOf(began: Began, text: string): Job {
  const { wants } = split(text),
    whom = wants ? whomIn(began.now, wants) : null;
  const spared = (whom?.not ?? []).map((who) => ({ kind: "spare" as const, who }));
  const { wishes } = wishesIn(began.real, text);
  return { ...began, text, whom, asked: withWishes(began.real, [...spared, ...wishes]) };
}

type Answer = { did: Did | null; from: Day };
export async function several(began: Began, parts: string[], attempt: Try): Promise<Did> {
  const partOf = (text: string, now: Day, asked: Day): Job => ({ ...began, text, now, asked, whom: null });
  const start = partOf(began.text, began.now, began.real);
  const atOnce = together(start, parts);
  if (atOnce) return atOnce;

  const wanted = parts.map((text) => wishesIn(began.real, text).wishes);
  // What they ask of the whole plan comes first, because it may take a new plan, and that would undo the rest.
  const order = parts.map((_, i) => i).sort((a, b) => +!wanted[a]!.length - +!wanted[b]!.length);
  const answers: Answer[] = [];
  const at: { day: Day; asked: Day; pulls: Pull[]; isAfresh: boolean } = {
    ...{ day: began.now, asked: began.real, pulls: [], isAfresh: false },
  };
  /** What they have now, and what comes next must not take away again. */
  const held = new Map<string, string>();
  const isHeld = (day: Day) => [...held].every(([key, row]) => rowOf(day, key) === row);

  for (let round = 0; round < ROUNDS; round++) {
    let isNew = false;
    for (const i of order) {
      const text = parts[i]!,
        last = answers[i];
      // What took somebody to think about is not thought about twice.
      if (
        last &&
        (last.from === at.day || last.did?.changed || isDoneAlready(last) || !plainly(at.day, text))
      )
        continue;
      const asked = wanted[i]!.length ? withWishes(at.asked, wanted[i]!) : at.asked;
      const job = partOf(text, at.day, asked);
      let did = await attempt(job);
      if (did?.changed && !isHeld(did.day))
        did = { ...nothing(job), no: "That does not go together with the rest of what you said." };
      answers[i] = { did, from: at.day };
      if (did && (did.changed || isDoneAlready(answers[i]!))) at.asked = asked;
      if (!did?.changed) continue;
      isNew = true;
      const named = thingsIn(at.day, text).map(({ key }) => key);
      Object.assign(at, {
        day: did.day,
        isAfresh: at.isAfresh || did.isAfresh,
        pulls: did.isAfresh ? did.pulls : [...at.pulls, ...did.pulls],
      });
      for (const key of named) held.set(key, rowOf(at.day, key));
    }
    if (!isNew) break;
  }

  const days = partOf(began.text, at.day, at.asked);
  const stillWorks = ({ pulls }: Offer) => {
    const day = works(days, pulls);
    return !!day && isHeld(day);
  };
  const offers = answers.map(({ did }) => (did?.offers ?? []).filter(stillWorks));
  const says = answers.map(({ did, from }, i) =>
    sayOne(
      parts[i]!,
      did,
      from,
      offers.some(({ length }) => length > 0),
    ),
  );
  const isAll = answers.every((one) => (one.did?.changed && !one.did.no) || isDoneAlready(one));
  const changed = answers.some(({ did }) => did?.changed);
  return {
    ...{ day: at.day, pulls: at.pulls, isAfresh: at.isAfresh, changed, offers: inTurn(offers) },
    heard: allOf(answers.map(({ did, from }, i) => did && heardIn({ ...began, now: from }, parts[i]!, did))),
    says: [...(isAll && changed ? ["Done."] : []), ...new Set(once(says))].join(" "),
  };
}

const allOf = (all: (Fresh | null)[]): Fresh => ({
  wishes: all.flatMap((one) => one?.wishes ?? []),
  gone: all.flatMap((one) => one?.gone ?? []),
});
const rowOf = (day: Day, key: string) =>
  JSON.stringify(day.things.find((thing) => thing.key === key) ?? null);
const isDoneAlready = ({ did }: Answer) => !!did && !did.changed && did.no === undefined && did.says === SO;

/** "Lunch at 10 and the dentist at 1": each is in the way of the other, and both together work. */
function together(job: Job, parts: string[]): Did | null {
  const wishes = parts.map((text) => plainly(job.now, text));
  const pulls = wishes.map((wish) => wish && pullsOf(job, wish));
  if (pulls.some((all) => !all)) return null;
  const all = pulls.flat() as Pull[],
    day = after(job.now, all);
  if (typeof day === "string" || missing(job, day).length) return null;
  // One of two hours for the same thing is not done.
  if (new Set(wishes.map((wish) => wish!.thing.key)).size < wishes.length) return null;
  const did: Did = {
    ...{ ...nothing(job), day, pulls: all, changed: true },
    says: ["Done.", ...new Set(changes(job.now, day).map(({ says }) => says))].join(" "),
  };
  return { ...did, heard: allOf(parts.map((text) => heardIn(job, text, did))) };
}

/** The first of each, then the second of each, until there are enough. */
function inTurn(all: Offer[][]): Offer[] {
  const longest = Math.max(...all.map(({ length }) => length));
  const found = Array.from({ length: longest }, (_, i) => all.flatMap((one) => one[i] ?? [])).flat();
  return found.filter((one, i) => found.findIndex(({ says }) => says === one.says) === i).slice(0, OFFERS);
}

/** That nothing else works is said once, after the last one it is true of. */
const once = (says: string[]) =>
  says.map((one, i) =>
    one.endsWith(NOTHING_ELSE) && says.slice(i + 1).some((next) => next.endsWith(NOTHING_ELSE))
      ? one.slice(0, -NOTHING_ELSE.length).trim()
      : one,
  );

/** One wish and what became of it, in two short sentences at most. */
function sayOne(text: string, did: Did | null, from: Day, hasOffers: boolean): string {
  const wish = plainly(from, text);
  if (!did) return `I didn’t get “${text}”. Say that part again in other words.`;
  const told = did.changed && tell(changes(from, did.day), thingsIn(from, text));
  if (told) return did.no ? `${told} ${upper(firstOf(did.no))}` : told;
  if (did.no === undefined) return did.says === SO ? so(from, text, wish) : did.says;
  const why = firstOf(did.no),
    name = wish && nameThing(wish.thing);
  // "You can't do both" says enough when the thing and its hour are in it.
  const says =
    wish?.at !== undefined && !why.toLowerCase().includes(name!.toLowerCase())
      ? `${upper(name!)} can’t be at ${clock(wish.at)}: ${low(from, why)}`
      : why;
  return hasOffers ? says : `${says} ${NOTHING_ELSE}`;
}
/** What they asked for, and how much more changed because of it. */
function tell(all: Change[], named: Thing[]): string {
  const isNamed = ({ thing }: Change) => named.some(({ key }) => thing.split("~")[0] === key.split("~")[0]);
  // Both halves of a thing that two of you do are off: that is one sentence.
  const [first, second, ...rest] = [...all.filter(isNamed), ...all.filter((one) => !isNamed(one))].filter(
    ({ says }, i, those) => those.findIndex((one) => one.says === says) === i,
  );
  if (!second) return first?.says ?? "";
  return `${first!.says} ${rest.length ? `And ${rest.length + 1} more changes.` : second.says}`;
}
/** It is like that already, in the words of what they asked for. */
function so(day: Day, text: string, wish: Wish | null): string {
  const hand = wish ? null : handIn(day, text);
  if (hand) return `${upper(doesThing(day, hand.thing))} already.`;
  if (!wish) return SO;
  const { thing, how } = wish,
    is = `${upper(nameThing(thing))} ${agree(thing, "is")}`;
  const where = { home: "at home", online: "online", at: `at ${clock(thing.start)}` }[how as "home"];
  return `${is} ${where ?? "off today"} already.`;
}
const firstOf = (says: string) => /^.+?[.!?](?=\s|$)/.exec(says)?.[0] ?? says;

/**
 * "Move the dentist to 5 and don't ask Jo", and no day does both. Nothing was changed. This says why, and whatever would work
 * without the other is something to tap.
 */
export async function neither(began: Began, parts: string[], did: Did, attempt: Try): Promise<Did> {
  const says: string[] = [],
    offers: Offer[][] = [];
  for (const text of parts) {
    const job = jobOf(began, text);
    // Nobody thinks about it once more: that is what they have just done.
    if (!job.whom && !plainly(began.now, text)) return did;
    const one = await attempt(job);
    if (!one) return did;
    if (one.changed && !one.isAfresh && one.pulls.length <= LEVERS_PER_OFFER)
      offers.push([
        {
          says: asWish(job.whom ? text : tell(changes(began.now, one.day), [])),
          pulls: one.pulls as Offer["pulls"],
        },
      ]);
    else if (!one.changed) {
      says.push(
        job.whom && one.says === SO
          ? whoIsAsked(began.real, began.now)
          : sayOne(text, one, began.now, one.offers.length > 0),
      );
      offers.push(one.offers);
    }
  }
  const tap = inTurn(offers);
  if (!says.length) says.push(`I can’t do both at once. ${tap.length ? "One of them works." : NOTHING_ELSE}`);
  return { ...did, says: says.join(" "), offers: tap };
}
const asWish = (text: string) => upper(text.replace(/[\s.!?]+$/, ""));
