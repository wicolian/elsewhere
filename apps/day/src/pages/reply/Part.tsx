import { clock, SAMPLES } from "day-rules";
import type { api } from "../../../convex/_generated/api";
import type { Shown } from "../../../convex/shows";

export type Letter = typeof api.replies.view._returnType;
export type Part = Letter["things"][number];

export const actorOf = ({ sample, to }: Letter) =>
  sample ? SAMPLES.flatMap((one) => one.day.people).find((p) => p.name === to) : undefined;

/** A letter from before we drew them only knows what it is about. */
export const showsOf = ({ shows, things }: Letter): Shown[] =>
  shows ??
  things
    .toSorted((a, b) => a.start - b.start)
    .map(({ key, title, place, start, end, state }) => ({
      ...{ thing: key, what: title, place, start, end, on: state === "on", was: null },
      how: state === "on" ? hours(start, end) : state === "later" ? "Another day" : "Not today",
    }));
const hours = (start: number, end: number) => `${clock(start)} to ${clock(end)}`;

export const Hours = ({ part }: { part: Part }) =>
  part.state === "on" ? (
    <time>{hours(part.start, part.end)}</time>
  ) : (
    <span>{part.state === "later" ? "Another day" : "Off"}</span>
  );
