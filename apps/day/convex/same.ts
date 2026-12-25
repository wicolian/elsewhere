// When two plans are the same day. The page and the phone show such a day once, and say who else came to it.
import type { Day } from "day-rules";

/** Two days with the same shape are the same day to whoever lives it. */
export const shapeOf = ({ things }: Day): string =>
  things
    .map(({ key, state, start, end, doer, place, ride }) =>
      state === "on" ? [key, start, end, doer, place, ...(ride ? [ride] : [])].join(" ") : `${key} ${state}`,
    )
    .sort()
    .join("\n");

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
