// When two plans are the same day. The page and the phone show such a day once, and say who else came to it.
import { isAlike, isSameWay } from "day-rules";
import type { Day } from "day-rules";
import type { Doc } from "./_generated/dataModel";

/** Two days with the same shape are the same day to whoever lives it. */
export const shapeOf = ({ things }: Day): string =>
  things
    .map(({ key, state, start, end, doer, place, ride }) =>
      state === "on" ? [key, start, end, doer, place, ...(ride ? [ride] : [])].join(" ") : `${key} ${state}`,
    )
    .sort()
    .join("\n");

/**
 * The shape each of these days goes by: its own, or that of the first one before it that a person would call the same day. On a day
 * in somebody's own words that is one way out, made of the same changes.
 */
export function shapesOf(real: Day, made: { day: Day; works: boolean }[]): string[] {
  const days: { day: Day; shape: string }[] = [],
    isSame = real.friend ? isSameWay : isAlike;
  return made.map(({ day, works }) => {
    const shape = shapeOf(day);
    const same = works && days.find((one) => isSame(real, one.day, day));
    if (same) return same.shape;
    if (works) days.push({ day, shape });
    return shape;
  });
}

/** How the eight look next to each other. A plan that has changed since is like no other, until they are compared again. */
export const lookOf = ({ looked, outcome }: Pick<Doc<"agents">, "looked" | "outcome">) =>
  outcome && looked?.shape === outcome.shape ? looked : { like: outcome?.shape ?? null, untrue: null };

/** Every day once, in the order given. The first plan to come to it stands for the others. No shape is like no other. */
export function once<Plan>(plans: Plan[], shape: (plan: Plan) => string | null) {
  const days: { plan: Plan; same: Plan[] }[] = [];
  for (const plan of plans) {
    const mine = shape(plan);
    const day = mine === null ? undefined : days.find((one) => shape(one.plan) === mine);
    if (day) day.same.push(plan);
    else days.push({ plan, same: [] });
  }
  return days;
}

/** What the things are called that somebody said no to. */
export const titlesOf = (things: { key: string; title: string }[], keys: readonly string[] = []) =>
  things.filter(({ key }) => keys.includes(key)).map(({ title }) => title);
