// What Dad makes of an idea, by the rules of his own weekend. His side of the page asks this too, while something is still in the
// air, so that he can open his mouth the moment it lands. What counts is what the server says.
import { DAY, FIVE, meet } from "./fit";
import type { Line } from "./lines";

const NOON = 12 * 60,
  NIGHT = 21 * 60;

type His = { id: string; toy: string; at: number; minutes: number; off: boolean; isPrivate: boolean };
/** `his`: all that Dad knows of, as the idea would have it. `moved`: what was moved last. `refused`: how often it was choir already. */
export function judge(his: readonly His[], moved: string, refused: number): Line {
  const thing = his.find(({ id }) => id === moved),
    others = his.filter(({ id }) => id !== moved);
  if (!thing) return "back";
  const inWay = others.filter((other) => meet(other, thing));
  const isFiveFree = others.every((other) => !meet(other, { ...thing, at: FIVE }));
  if (inWay.some(({ isPrivate }) => isPrivate)) return !isFiveFree ? "clash" : refused ? "again" : "choir";
  const isDinner = thing.toy === "food",
    on = inWay.find((other) => thing.at >= other.at);
  if (on?.toy === "park") return "football";
  if (on?.toy === "pool" && isDinner) return "swim";
  if (isDinner && thing.at % DAY < NOON) return "early";
  if (inWay.length) return "clash";
  return isDinner && thing.at % DAY >= NIGHT ? "late" : "works";
}

/**
 * All that was moved, and `last` first of it. When that one is fine, he still minds what does not fit from before: a yes is to
 * the whole weekend. `about` is the one he speaks of.
 */
export function judgeAll(
  his: readonly His[],
  was: ReadonlyMap<string, number>,
  last: string,
  refused: number,
): { line: Line; about: string } {
  const moved = his.filter(({ id, at }) => id !== last && was.has(id) && was.get(id) !== at);
  for (const about of [last, ...moved.map(({ id }) => id)]) {
    const line = judge(his, about, refused);
    if (line !== "works") return { line, about };
  }
  return { line: "works", about: last };
}
