import type { TemperKey } from "day-rules";
import type { Plan } from "../../live/types";

/** Who believes the opposite, whoever disagrees most first. Put next to each other, the lines in `CREED` answer each other. */
const AGAINST: Record<TemperKey, [TemperKey, ...TemperKey[]]> = {
  ask: ["quiet", "home"],
  quiet: ["ask", "people"],
  keep: ["room", "evening", "big"],
  big: ["people", "evening", "keep"],
  people: ["big", "quiet"],
  home: ["big", "ask"],
  room: ["keep", "big"],
  evening: ["big", "keep"],
};

/**
 * The planner to argue with our pick: its day works, and is another day. Whoever is still at work may yet. null: nobody.
 * `past`: they have argued before on this day. Nobody wants to hear the same two again, so then the plan speaks for itself.
 */
export function rivalOf(
  pick: Plan,
  plans: Plan[],
  isGood: (plan: Plan) => boolean,
  past: readonly string[],
  /** On a day of your own the two who believe the opposite may agree. Then whoever still made another day speaks for it. */
  orAnybody = false,
): string | null {
  if (past.includes(pick.key)) return null;
  const could = (key: string) =>
    plans.some(
      (p) => p.key === key && (p.doing !== null || (isGood(p) && !p.unkept.length && p.shape !== pick.shape)),
    );
  const others = orAnybody ? plans.map(({ key }) => key) : [];
  return (
    [...AGAINST[pick.key as TemperKey], ...others].find((key) => !past.includes(key) && could(key)) ?? null
  );
}
