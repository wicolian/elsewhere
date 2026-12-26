// "Find me a way": the planners of `day-rules` look for an hour at which nobody is in two places. They see what everybody has,
// also what is private, so what comes out is an hour and never a reason. No model is asked.
import { LeverError, plan, problems, pull, TEMPERS } from "day-rules";
import type { Day, PlaceKind, Thing as DayThing } from "day-rules";
import { DAY, dayOf, isHour, meet } from "./fit";
import type { Person } from "./fit";

type Any = {
  id: string;
  name: string;
  toy: string;
  who: Person[];
  at: number;
  minutes: number;
  off: boolean;
};

/** Nobody has dinner before noon. */
const isMeal = ({ toy }: Any, at: number) => toy !== "food" || at % DAY >= 12 * 60;
/** Dinner is in the evening. Five comes first, as with our own Dad, and by ten everybody is at home. */
const EVENING = [17, 16, 18, 20].map((hour) => hour * 60);

/** One of the two days, the way the planners know a day. Only the thing in question may move. */
function asDay(things: Any[], moving: Any, which: number): Day {
  const start = moving.at % DAY;
  const asThing = (one: Any, start: number, isFree: boolean): DayThing => ({
    ...{ key: one.id, title: one.name, place: one.toy as PlaceKind, where: one.name },
    ...{ start, end: start + one.minutes, doer: one.who[0]!, with: one.who.slice(1), weight: 3 },
    ...{ firm: isFree ? ["who", "place", "today"] : ["time", "who", "place", "today"], light: false },
    ...{ state: "on", stuck: null },
  });
  return {
    ...{ minute: 0, travel: 0, wrong: null },
    // By ten everybody is at home.
    blocks: moving.who.map((who) => ({
      ...{ key: `night-${who}`, who, from: 22 * 60, until: 26 * 60, where: null, why: "asleep" },
    })),
    people: (["mia", "dad", "jo"] as const).map((key, ink) => ({
      ...{ key, name: key, role: key === "mia" ? "you" : "adult", side: "home", ink },
    })),
    things: [
      ...things
        .filter((one) => one.id !== moving.id && !one.off && dayOf(one.at) === which)
        .map((one) => asThing(one, one.at % DAY, false)),
      asThing(moving, start, true),
    ],
  };
}

/** The free hour nearest to where it is now, on that day before the other one. `real`: where it is without any what if. */
export function wayFor(things: Any[], id: string, real: number): number | null {
  const asked = things.find((one) => one.id === id);
  if (!asked) return null;
  const moving = isMeal(asked, asked.at) ? asked : { ...asked, at: dayOf(asked.at) * DAY + 12 * 60 };
  const others = things.filter((one) => one.id !== id && one.who.some((who) => moving.who.includes(who)));
  const today = dayOf(moving.at);
  if (asked.toy === "food")
    for (const which of [today, 1 - today])
      for (const minute of EVENING) {
        const at = which * DAY + minute;
        if (at !== real && at !== asked.at && !others.some((other) => meet(other, { ...asked, at })))
          return at;
      }
  for (const which of [today, 1 - today]) {
    const day = asDay(things, moving, which);
    const found = new Set<number>();
    if (!problems(day, day).length) found.add(moving.at % DAY);
    for (const { key } of TEMPERS) {
      let after = day;
      try {
        for (const { name, args } of plan(day, key).pulls) after = pull(after, name, args).day;
      } catch (error) {
        if (!(error instanceof LeverError)) throw error;
        continue;
      }
      const it = after.things.find(({ key }) => key === id);
      // The planners know quarters of an hour, and this weekend only whole ones.
      if (it?.state === "on")
        for (const round of [Math.floor, Math.ceil]) found.add(round(it.start / 60) * 60);
    }
    const [best] = [...found]
      .map((minute) => which * DAY + minute)
      .filter(
        (at) =>
          at !== real &&
          at !== asked.at &&
          isHour(at) &&
          isMeal(moving, at) &&
          !others.some((other) => meet(other, { ...moving, at })),
      )
      .sort((a, b) => Math.abs((a % DAY) - (moving.at % DAY)) - Math.abs((b % DAY) - (moving.at % DAY)));
    if (best !== undefined) return best;
  }
  return null;
}
