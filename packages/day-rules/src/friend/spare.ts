// When most of the eight came to the same way out, some of them look once more: for the day on which that one falls through.
import { hourOf, problems } from "../problems.ts";
import type { Day, Step, Thing } from "../types.ts";
import { clock, inside } from "../words.ts";
import { followed } from "./change.ts";
import { beside, withFreed } from "./way.ts";
import type { WayOut } from "./way.ts";

/** So many ways out to choose between are enough. */
const ENOUGH = 3;
const HALF_AN_HOUR = 30;

/** What somebody sees of a way on the day. Ten minutes more or less are no other way. */
function seen(day: Day, { steps }: WayOut): string {
  const was = new Map(day.things.map((one) => [one.key, look(one)]));
  return followed(day, steps)
    .day.things.map((one) => [one.key, look(one)] as const)
    .filter(([key, now]) => was.get(key) !== now)
    .map((one) => one.join(" "))
    .toSorted()
    .join("\n");
}
const look = ({ state, doer, place, start }: Thing) =>
  state === "on" ? [doer, place, Math.round(start / HALF_AN_HOUR)].join(" ") : state;

/** Whose yes it hangs on, or who does it. */
function hangsOn(day: Day, steps: readonly Step[]): string | null {
  const asked = steps.flatMap(({ tells }) => tells ?? []).find(({ asks }) => asks)?.name,
    who = steps.find((one) => one.who && one.who !== "you")?.who;
  return asked ?? day.people.find(({ key }) => key === who)?.name ?? null;
}

/** A call that ends at four, and Sam waits at the school at four: the clock lets that pass, and nobody should have to run. */
function isReached(day: Day, key: string): boolean {
  const one = day.things.find((thing) => thing.key === key)!;
  return !day.things.some(
    ({ key: other, state, doer, start, end }) =>
      other !== key &&
      state === "on" &&
      doer === one.doer &&
      start - day.travel < one.end &&
      end + day.travel > one.start,
  );
}

const EARLY = 8 * 60,
  LATE = 20 * 60;
/**
 * Two things at one hour: hours at which one of them fits, and then nothing on the day is wrong any more. The last one before
 * its own and the first one after. Whoever only thinks in words puts the plumber at 3 and forgets the way to school.
 */
function hoursThatFit(day: Day): string[] {
  const fits = (thing: Thing, start: number): boolean => {
    const step: Step = {
        do: "move",
        says: "",
        thing: thing.key,
        start,
        end: start + thing.end - thing.start,
      },
      { day: after, refused } = followed(day, withFreed(day, [step]));
    return !refused.length && !problems(after).length && isReached(after, thing.key);
  };
  return day.things
    .filter((one) => one.state === "on" && beside(one, day.things))
    .flatMap((thing) => {
      const all = [];
      for (let at = Math.max(EARLY, hourOf(day) + HALF_AN_HOUR); at <= LATE; at += HALF_AN_HOUR)
        if (at !== thing.start && fits(thing, at)) all.push(at);
      const before = all.findLast((at) => at < thing.start),
        after = all.find((at) => at > thing.start),
        hours = [before, after].filter((at) => at !== undefined);
      return hours.length ? [`“${thing.title}” at ${hours.map(clock).join(" or at ")}`] : [];
    });
}

/** `isIf`: this one is only for when somebody says no. It is never the one that is told first. */
export type Spare = {
  at: number;
  told: string;
  isIf: boolean;
  /** what they said no to moving */ stays: string[];
};

/** What the way asks somebody to move. When they say no, it stays where it is, at any other hour too. */
function movedIn(day: Day, { steps }: WayOut): Thing[] {
  if (!steps.some(({ tells }) => tells?.some(({ asks }) => asks))) return [];
  const after = new Map(followed(day, steps).day.things.map((one) => [one.key, one]));
  return day.things.filter(({ key, start }) => {
    const now = after.get(key);
    return now?.state === "on" && now.start !== start;
  });
}
/** "If your boss can’t, you present at 4:11": that is what the boss just said no to. */
export function movedAnyway(day: Day, { stays }: Spare, way: WayOut): string[] {
  const after = new Map(followed(day, way.steps).day.things.map((one) => [one.key, one]));
  return day.things.flatMap(({ key, title, start }) => {
    const now = after.get(key);
    return stays.includes(key) && now?.state === "on" && now.start !== start
      ? [
          `“${title}” stays at ${clock(start)}: they have just said no to another hour. Something else gives way.`,
        ]
      : [];
  });
}

/**
 * Who of them looks again, by their places, and what each hears. Nobody, when there is enough to choose from. `nobodys`: what
 * somebody who looked at all the ways would tell nobody.
 */
export function spares(day: Day, ways: readonly (WayOut | null)[], nobodys: readonly string[] = []): Spare[] {
  const groups = new Map<string, number[]>();
  ways.forEach((way, at) => {
    if (!way || way.wrong.length) return;
    const is = seen(day, way);
    groups.set(is, [...(groups.get(is) ?? []), at]);
  });
  const all = [...groups.values()].toSorted((a, b) => b.length - a.length),
    [most] = all;
  if (!most || all.length >= ENOUGH) return [];
  const free = [...ways.keys()].filter((at) => !all.some(([first]) => first === at)),
    name = hangsOn(day, ways[most[0]!]!.steps),
    had = JSON.stringify(all.map(([first]) => ways[first!]!.says));
  const hours = hoursThatFit(day),
    fit = hours.length ? ` A clock says that these hours fit with everything else: ${hours.join("; ")}.` : "";
  const not = nobodys.length ? ` Nobody should be told these: ${JSON.stringify([...new Set(nobodys)])}.` : "";
  const stays = name ? movedIn(day, ways[most[0]!]!) : [],
    still = stays.map(({ title, start }) => ` “${title}” stays at ${clock(start)} then.`).join("");
  const looks = [
    ...(name
      ? [
          `${name} may say no, or not be there. What do they do then? Your way does not count on ${name} for it.${still} "says" begins with "If ${inside(name)} can’t, ".`,
        ]
      : []),
    `Whatever stays where it is in those ways gives way in yours: with two things at one hour, move the other one.`,
    `Yours asks for nothing that those ways ask for: it is done at another hour, by phone, at another place, by somebody who is paid for it, or it is shorter.`,
  ];
  return looks.slice(0, free.length).map((look, i) => ({
    at: free[i]!,
    isIf: name !== null && i === 0,
    stays: name !== null && i === 0 ? stays.map(({ key }) => key) : [],
    told: `There is no "yours" this time. The others tell these ways already: ${had} Find another one, that is still missing, so that there is something to fall back on.${not} ${look} Whatever that leaves in trouble is solved too, and every hour fits with what comes before and after it, with twenty minutes for the way.${fit} What nobody would move for you, a school, a court, a train, stays. Only a way that somebody sensible would really follow: when there is none, "steps" is [].`,
  }));
}
