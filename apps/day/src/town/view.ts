import { problems, type Day, type Problem, type Thing } from "day-rules";
import type { Plot, View } from "./stage";

const HOUR = 60;
/** Where the road of a day begins that has nothing on it yet. */
const MORNING = 8 * HOUR;

/**
 * Turns a day into what the town needs to draw it. In a copy, `real` is the day it was copied from. The road is at least
 * `hours` long.
 */
export function viewOf(
  day: Day,
  o: { real?: Day; you?: number; found?: Problem[]; hours?: number } = {},
): View {
  const found = o.found ?? problems(day);
  const inTrouble = new Set(found.flatMap((problem) => problem.things));
  const was = new Map((o.real?.things ?? []).map((thing) => [thing.key, thing]));
  const coats = new Map(day.people.map((person) => [person.key, person]));
  const plots = day.things.map((thing): Plot => {
    const old = was.get(thing.key);
    const others = [...new Set([thing.doer, ...thing.with])].filter((key) => key !== null && key !== "you");
    return {
      key: thing.key,
      kind: thing.place,
      from: thing.start,
      until: thing.end,
      mine: thing.doer === "you",
      light: thing.light,
      state: thing.state,
      people: others.flatMap((key) => {
        const person = coats.get(key!);
        return !person || person.role === "desk"
          ? []
          : [{ coat: person.ink, child: person.role === "child" }];
      }),
      changed: o.real !== undefined && (!old || !alike(old, thing)),
      trouble: thing.state === "on" && inTrouble.has(thing.key),
    };
  });
  const shown = span(day, o.hours ?? 6);
  return {
    ...shown,
    you: Math.max(shown.start, o.you ?? day.minute),
    plots,
    cracks: cracksOf(day, found),
    epicentre: found[0]?.at ?? day.minute,
  };
}

const alike = (a: Thing, b: Thing) =>
  a.start === b.start && a.end === b.end && a.doer === b.doer && a.state === b.state && a.place === b.place;

/** From the full hour before now, or before the first thing when that is later, to the full hour after the last. */
function span(day: Day, hours: number) {
  const on = day.things.filter((thing) => thing.state === "on");
  const first = on.length ? Math.min(...on.map((thing) => thing.start)) - HOUR : MORNING;
  const begins = Math.max(day.minute, first);
  const last = Math.max(begins + hours * HOUR, ...on.map((thing) => thing.end));
  const start = Math.floor((begins - 20) / HOUR) * HOUR;
  return { start, end: Math.ceil((last + 20) / HOUR) * HOUR };
}

/**
 * The road breaks where something cannot happen. A thing that only needs you nearby (a child asleep) would break the
 * whole afternoon, so when two things clash, only the shorter one breaks the road.
 */
function cracksOf(day: Day, found: Problem[]) {
  const things = new Map(day.things.map((thing) => [thing.key, thing]));
  return found.flatMap((problem) => {
    const parts = problem.things.flatMap((key) => things.get(key) ?? []);
    const busy = parts.filter((thing) => !thing.light);
    return (busy.length ? busy : parts.slice(0, 1)).map((thing) => {
      const from = Math.max(thing.start, day.minute);
      return { from, until: Math.min(Math.max(thing.end, from + 20), from + 4 * HOUR) };
    });
  });
}
