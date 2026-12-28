// One way out, from what a model wrote to steps for the copy of the day, and what a clock has to say about it.
import { problems } from "../problems.ts";
import { atRoundHours, midSentence } from "./plainly.ts";
import type { Day, Step, Suggestion, Tell, Thing } from "../types.ts";
import { clock, noStop } from "../words.ts";
import { followed } from "./change.ts";
import { HOUR, hourAfter } from "./ends.ts";
import { asPlans, hasRefused, jsonIn, suggested, whoIs } from "./friend.ts";

/** `wrong`: what could not be done, and what does not work in the hours. */
export type WayOut = Suggestion & { wrong: string[] };

/** `isSpare`: for when the first way falls through. Then an hour that others set may be asked for as well. */
export function wayOf(day: Day, written: string, isSpare = false): WayOut | null {
  const [given] = asPlans([jsonIn(written)]);
  if (!given?.steps.length) return null;
  const plan = atRoundHours(day, given),
    way = suggested(day, plan),
    { day: after, done, refused } = followed(day, withFreed(day, way.steps));
  const told = withMessages(day, done, plan.messages).map((step) => ({
      ...step,
      says: midSentence(day, step.says),
    })),
    says = midSentence(day, way.says),
    [first, ...rest] = told;
  const open =
    [way.open && `${noStop(midSentence(day, way.open))}.`, unasked(day, after, told, way)]
      .filter(Boolean)
      .join(" ") || null;
  return {
    ...{ ...way, says, open },
    // The whole of it goes with its first step, so that whoever sees the day can say what it is about.
    steps: first ? [{ ...first, way: { says, open } }, ...rest] : [],
    wrong: [
      ...refused,
      ...problems(after, day).map(({ says }) => says),
      ...(isSpare ? [] : moved(day, after)),
      ...taken(day, after),
      ...leftAlone(day, after),
      ...tooQuick(day, way.steps),
      ...stillThere(day, after, [says, ...way.steps.map((step) => step.says ?? "")]),
    ],
  };
}

/** What whoever read the day thought of right away, as steps that can be done, for when there is nobody to think about it longer. */
export function ideasOf(day: Day): Step[][] {
  return (day.friend?.plans ?? []).flatMap(({ says, open, steps: given }) => {
    const { done } = followed(day, withFreed(day, given)),
      [first, ...rest] = done;
    if (!first) return [];
    const steps = [{ ...first, way: { says, open } }, ...rest];
    return [eased(day, { says, open, steps, wrong: [] }, true).steps];
  });
}

/**
 * Twenty minutes for a way are a guess, and no reason to throw a plan away: that goes into what it leaves open. `isBest`: nobody
 * has one without a fault. Then the best of them is still told, and says everything that is left.
 */
export function eased(day: Day, way: WayOut, isBest = false): WayOut {
  const [first, ...rest] = way.steps,
    left = problems(followed(day, way.steps).day, day).filter(({ kind }) => isBest || kind === "travel");
  if (!first || !left.length) return way;
  const says = left.map((one) => one.says),
    open = [...(way.open ? [`${noStop(way.open)}.`] : []), ...says.slice(0, 2)].join(" "),
    fine = left.map(({ kind, things }) => [kind, ...things].join(" "));
  return {
    ...{ ...way, open, steps: [{ ...first, way: { says: way.says, open, fine } }, ...rest] },
    wrong: way.wrong.filter((one) => !says.includes(one)),
  };
}

/** The flight at 5 does not go any more. Whoever takes the next one has moved nothing. */
const isCancelled = ({ place, stuck }: Thing): boolean =>
  (place === "airport" || place === "station") && /\bcancel/i.test(stuck ?? "");

/** The viva is at 11, and without the kit it can't be: then somebody brings the kit. It may still move, when nothing else helps. */
const moved = (day: Day, after: Day): string[] =>
  after.things.flatMap((now) => {
    const was = day.things.find(({ key }) => key === now.key);
    const isInside = was?.within && now.start >= was.within.from && now.end <= was.within.until;
    return was?.stuck &&
      !isCancelled(was) &&
      was.firm.includes("time") &&
      now.state === "on" &&
      now.start !== was.start &&
      !isInside
      ? [
          `“${was.title}” is at ${clock(was.start)}, and that hour is set by others. Look for what it needs at that hour first.`,
        ]
      : [];
  });

/**
 * An interview at eleven, online or at one instead: that is up to them as well. When the plan asks nobody, and does not say so
 * itself, it stands with what the plan leaves open.
 */
function unasked(day: Day, after: Day, steps: readonly Step[], { says, open }: Suggestion): string | null {
  const isAsked = steps.some(({ tells }) => tells?.some(({ asks }) => asks));
  if (isAsked || /\b(?:agree|ask|okay|ok|yes|allow|let you|confirm)/i.test(`${says} ${open ?? ""}`))
    return null;
  const [other] = after.things.filter((now) => {
    const was = day.things.find(({ key }) => key === now.key);
    if (!was || now.state !== "on" || !was.firm.includes("time") || isCancelled(was) || was.place === "home")
      return false;
    const isInside = was.within && now.start >= was.within.from && now.end <= was.within.until;
    return (now.start !== was.start || now.end !== was.end) && !isInside
      ? true
      : now.place === "online" && was.place !== "online";
  });
  return other ? `“${other.title}” changes only if they agree. Ask them first.` : null;
}

/** "The other yards", when there is one: nobody said that there are more. */
const isMadeUp = (where: string) => /\b(?:other|another|second)\b/i.test(where);

/** HR has the big room until 11, and somebody else presents in it at 9:15: that is the same room at the same hour. */
function taken(day: Day, after: Day): string[] {
  const waits = day.things.filter((one) => one.taken && one.stuck),
    now = new Map(after.things.map((one) => [one.key, one])),
    isStill = (was: Thing) => {
      const one = now.get(was.key);
      return (
        one?.state === "on" && one.start === was.start && (one.where === was.where || isMadeUp(one.where))
      );
    };
  return waits
    .filter(
      (was) =>
        isStill(was) &&
        // The vet and the shearers both need the yards: once one of them comes later, the other one has them.
        !waits.some((one) => one !== was && one.start < was.end && one.end > was.start && !isStill(one)),
    )
    .map(
      ({ title, start }) =>
        `“${title}” is still in the same place at ${clock(start)}, and somebody else has it then. Another person there does not help. It needs another hour or another place, or whoever has it makes room.`,
    );
}

const BY_ROAD = /\b(?:taxi|cab|car|van|drives?|driving|lift|ride)\b/i;
/** Minutes of a way as somebody says them: "about 20 minutes", "an hour". "An hour and a half" is left alone. */
const minutesIn = (says: string): number | null => {
  const whole = /\b(half )?an hour\b(?! and)/i.exec(says);
  if (whole) return whole[1] ? 30 : 60;
  const told = /\b(\d+) ?(min(?:ute)?s?|h(?:ou)?rs?)\b/i.exec(says);
  return told ? Number(told[1]) * (/^h/i.test(told[2]!) ? 60 : 1) : null;
};
/** The train to Leeds is cancelled and takes an hour. Twenty minutes for a taxi are what a way in town takes, and
 * an hour is what the train takes. */
function tooQuick(day: Day, steps: readonly Step[]): string[] {
  const [gone] = day.things.filter((one) => isCancelled(one) && one.place === "station");
  if (!gone) return [];
  const its = gone.end - gone.start;
  return steps.flatMap(({ thing, says = "", start, end }) => {
    if ((thing !== undefined && thing !== gone.key) || !BY_ROAD.test(says)) return [];
    const took = minutesIn(says) ?? (start !== undefined && end !== undefined ? end - start : null);
    return took !== null && took <= its
      ? [
          `“${gone.title}” takes ${its} minutes, and by road it is ${took === its ? "not the same" : `never ${took}`}. Nobody said how long it takes by road: leave right away, give no minutes and no hour of arrival, and say in "open" that they look it up first.`,
        ]
      : [];
  });
}

const DONE_BY = new RegExp(
  String.raw`\b(?:home|back|out|done|finished) (?:again )?(?:by|at|before) (${HOUR})(?![\d:])`,
  "giu",
);
/** The haircut is from 11 to noon, and "leave it at 11 so you are home by 11:20" is a day that nobody can have. */
function stillThere(day: Day, after: Day, said: readonly string[]): string[] {
  const isYou = new Set(day.people.filter(({ role }) => role === "you").map(({ key }) => key)),
    out = after.things.filter(
      ({ state, doer, place }) =>
        state === "on" && isYou.has(doer!) && place !== "home" && place !== "online",
    );
  const found = said.flatMap((says) =>
    out
      .filter(({ title }) => wordsIn(title).some((word) => wordsIn(says).includes(word)))
      .flatMap(({ title, start, end }) => {
        const by = [...says.matchAll(DONE_BY)]
          .map(([, hour]) => hourAfter(hour!, start))
          .find((at) => at !== null && at < end);
        return by
          ? [
              `“${title}” is from ${clock(start)} to ${clock(end)}, so nobody is back by ${clock(by)}. Say the hour that is true, or give it another "end".`,
            ]
          : [];
      }),
  );
  return [...new Set(found)];
}
const wordsIn = (text: string): string[] => text.toLowerCase().match(/\p{L}{4,}/gu) ?? [];

const IS_CARE = /\b(?:babysit\w*|(?:baby ?)?sitter|child ?minder|nanny|child ?care)\b/i;
/** Three hours after whoever sits with the children has gone, it is still the same evening out. */
const SAME_OUTING = 180;
/** Mum sits with the children from 6:30 to 7:30, and the theatre is out at 11: somebody small is alone from then on. */
function leftAlone(day: Day, after: Day): string[] {
  const isYou = new Set(day.people.filter(({ role }) => role === "you").map(({ key }) => key)),
    on = after.things.filter(({ state }) => state === "on"),
    out = on.filter((one) => isYou.has(one.doer!) && one.place !== "home" && one.place !== "online"),
    care = on.filter((one) => !isYou.has(one.doer!) && IS_CARE.test(one.title));
  return care.flatMap((one) => {
    const was = day.things.find(({ key }) => key === one.key);
    // Hours that nobody touched are theirs to know.
    if (was && was.stuck === null) return [];
    const last = Math.max(...care.map(({ end }) => end)),
      later = out.filter(
        ({ start, end }) => start >= one.start && start <= one.end + SAME_OUTING && end > last,
      );
    return one.end === last && later.length
      ? [
          `“${one.title}” ends at ${clock(one.end)}, and they are out until ${clock(Math.max(...later.map(({ end }) => end)))}. Whoever sits with the children stays until they are back: give that stop its "end", and say that hour in the message too.`,
        ]
      : [];
  });
}

/** Something else that the same person is in at that hour. */
export const beside = (one: Thing, all: readonly Thing[]): boolean =>
  all.some(
    (other) =>
      other.key !== one.key &&
      other.state === "on" &&
      (other.doer === one.doer || other.with.includes(one.doer!)) &&
      other.start < one.end &&
      other.end > one.start,
  );

/**
 * The school meeting could not happen because the job in Douglas is at the same hour. Now that the job is moved it can, also
 * when the planner forgot to say so.
 */
export function withFreed(day: Day, steps: Step[]): Step[] {
  const touched = new Set(steps.map(({ thing }) => thing)),
    { day: after } = followed(day, steps);
  const freed = day.things.filter(
    (one) =>
      one.stuck !== null &&
      one.state === "on" &&
      !touched.has(one.key) &&
      beside(one, day.things) &&
      !beside(one, after.things),
  );
  // Sipho has said no, and with the scan on another day they are free to do it themselves.
  const [you] = day.people.filter(({ role }) => role === "you"),
    left = day.things.filter(
      (one) =>
        one.state === "on" &&
        one.stuck === null &&
        !touched.has(one.key) &&
        hasRefused(day, one) &&
        !beside({ ...one, doer: you!.key }, after.things),
    );
  return [
    ...steps,
    ...left.map(({ key, title }): Step => {
      return { do: "give", thing: key, who: you!.key, says: `${title} yourself.` };
    }),
    ...freed.map(({ key, title, start }): Step => {
      return { do: "keep", thing: key, says: `“${title}” goes ahead at ${clock(start)}.` };
    }),
  ];
}

/** Each message goes with the step it is about: what that person does, or is in, and else the first one. */
function withMessages(
  day: Day,
  steps: Step[],
  messages: { to: string; asks: boolean; text: string }[],
): Step[] {
  const tells = steps.map((): Tell[] => []);
  if (!steps.length) return steps;
  const touched = new Set(steps.map(({ thing }) => thing)),
    saidNo = new Set(day.blocks.filter(({ about }) => about !== undefined).map(({ who }) => who));
  for (const { to: name, asks, text } of messages) {
    const to = whoIs(day, name);
    // Whoever has said no is left in peace today, and nobody hears twice that all is as it was.
    if (to !== null && saidNo.has(to)) continue;
    const theirs = day.things.filter((one) => to !== null && (one.doer === to || one.with.includes(to)));
    const isNamed = steps.some(
      ({ who, with: others, says }) =>
        who === to || others?.split(",").includes(to!) || (asks && says?.includes(name)),
    );
    if (!isNamed && theirs.length && !theirs.some(({ key }) => touched.has(key))) continue;
    const isIn = ({ thing, with: others }: Step) =>
        others?.split(",").includes(to!) === true ||
        day.things.some((one) => one.key === thing && (one.doer === to || one.with.includes(to!))),
      at = to === null ? -1 : steps.findIndex(({ who }) => who === to),
      about = at >= 0 ? at : to === null ? 0 : Math.max(0, steps.findIndex(isIn));
    if (!tells.flat().some((one) => one.name === name)) tells[about]!.push({ to, name, asks, text });
  }
  return steps.map((step, i) => (tells[i]!.length ? { ...step, tells: tells[i]! } : step));
}

/** The ways next to each other, for whoever chooses. */
export const sideBySide = (ways: readonly WayOut[]): object[] =>
  ways.map(({ says, steps, open, wrong }, i) => ({
    ...{ n: i + 1, says, steps: steps.map((one) => one.says) },
    ...(open ? { open } : {}),
    ...(wrong.length ? { wrong } : {}),
  }));

/** Which are worth telling, the best first, and which nobody should be told. The places in the list, from 0. */
function chosenFrom(written: string, many: number): Order | null {
  const all = jsonIn(written);
  if (!all) return null;
  const places = (given: unknown): number[] =>
    (Array.isArray(given) ? given : [])
      .map((one: unknown) => Number(typeof one === "object" && one !== null && "n" in one ? one.n : one) - 1)
      .filter((at, i, them) => Number.isInteger(at) && at >= 0 && at < many && them.indexOf(at) === i);
  const best = places(all.best);
  const same = (Array.isArray(all.same) ? all.same : []).map(places).filter((group) => group.length > 1);
  return best.length ? { best, same, bad: places(all.bad).filter((at) => !best.includes(at)) } : null;
}

/** `same`: the ways that only use other words, in groups, with the one that is told first. */
type Order = { best: number[]; bad: number[]; same?: number[][] };
/** Without somebody who chose, the clock says who is first: whoever leaves the least wrong. */
export const orderOf = (ways: readonly WayOut[], ifs: readonly number[] = []): Order => ({
  best: ways
    .map(({ wrong, open }, at) => ({ at, left: wrong.length + (open ? 1 : 0) }))
    .toSorted((a, b) => +ifs.includes(a.at) - +ifs.includes(b.at) || a.left - b.left)
    .map(({ at }) => at),
  bad: [],
});

/**
 * In the order of whoever looked at all of them. Of those, one that the clock finds a fault with goes last. What a way admits
 * itself is no fault: the honest one said what it costs, and the one that leaves a dying father at 9:40 did not. `ifs`: the
 * ways that begin with somebody's no. They come after those that need no such thing.
 */
export function chosenOrder(written: string, ways: readonly WayOut[], ifs: readonly number[] = []): Order {
  const chosen = chosenFrom(written, ways.length),
    plainly = orderOf(ways, ifs),
    isWrong = (at: number) => ways[at]!.wrong.length > 0;
  // They would tell one that a clock finds fault with, although there is one without a fault.
  if (!chosen || chosen.best.every(isWrong) !== ways.every(({ wrong }) => wrong.length)) return plainly;
  const rest = plainly.best.filter((at) => !chosen.best.includes(at) && !chosen.bad.includes(at));
  const best = [...chosen.best, ...rest].toSorted(
    (a, b) => +isWrong(a) - +isWrong(b) || +ifs.includes(a) - +ifs.includes(b),
  );
  // Whoever comes first of them is the one that is told, and never one that has a fault or that nobody should hear.
  const same = (chosen.same ?? [])
    .map((group) => best.filter((at) => group.includes(at) && !isWrong(at)))
    .filter((group) => group.length > 1);
  return { best, bad: chosen.bad, ...(same.length ? { same } : {}) };
}
