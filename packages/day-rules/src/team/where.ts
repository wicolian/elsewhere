import { inThing } from "../problems.ts";
import type { Day, Minute, Thing } from "../types.ts";
import { isAway } from "./load.ts";

/** Where somebody is in their day. This comes from their plans. Nobody's phone is asked. */
export type Whereabouts = {
  /** `late`: it has begun, and they are not there. `way`: they leave now to be on time. */
  is: "out" | "late" | "at" | "way" | "free";
  thing: Thing | null;
};

export function whereabouts(day: Day, who: string, minute: Minute): Whereabouts {
  if (isAway(day, who)) return { is: "out", thing: null };
  const mine = day.things
    .filter((one) => one.state === "on" && inThing(one, who))
    .sort((a, b) => a.start - b.start);
  const isIn = (one: Thing) => one.start <= minute && minute < one.end;
  const held = day.blocks.some((one) => one.who === who && one.from <= minute && minute < one.until);
  const now = mine.find(isIn);
  if (now) return { is: held ? "late" : "at", thing: now };
  if (held) return { is: "free", thing: null };
  const next = mine.find(({ start }) => start > minute),
    last = mine.findLast(({ end }) => end <= minute);
  const isFar = next && next.place !== "online" && next.where !== last?.where;
  if (isFar && next.start - minute <= day.travel) return { is: "way", thing: next };
  return { is: "free", thing: null };
}
