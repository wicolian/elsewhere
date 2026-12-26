import { measure } from "../measure.ts";
import type { Measure } from "../measure.ts";
import { troubles } from "../problems.ts";
import { promise } from "../promise.ts";
import { EVENING_STARTS, ROOM, TEMPERS } from "../tempers.ts";
import type { TemperKey } from "../tempers.ts";
import { considerate } from "../their-day.ts";
import type { Day } from "../types.ts";
import { asAsked } from "../wishes/as-asked.ts";
import { granted } from "../wishes/possible.ts";
import { isAlike } from "./apart.ts";
import { candidates } from "./candidates.ts";
import { trimmer } from "./needed.ts";
import { replay } from "./pulls.ts";
import type { Plan } from "./pulls.ts";
import { messages } from "./quieter.ts";

/**
 * How far a day falls short of each name, first what counts most. All zero: it does all that the name says. A name is a
 * promise next to the other plans too: nobody "keeps every promise" while the plan beside it cancels less.
 */
const SHORT: Record<TemperKey, (m: Measure) => number[]> = {
  ask: (m) => [m.takenOver ? 0 : 1],
  keep: (m) => [m.later + m.dropped],
  big: (m) => [m.gaveUpBig, m.keptBig ? 0 : 1],
  // Whoever has to say yes is what people count. Then everybody who only hears about it.
  quiet: (m) => [m.asks.length, messages(m)],
  home: (m) => [m.trips],
  room: (m) => [Math.max(0, ROOM - m.slack)],
  evening: (m) => [Math.max(0, m.endsAt - EVENING_STARTS)],
  people: (m) => [m.letDown],
};
/** Below nothing: the first falls less short than the second. */
const compare = (a: number[], b: number[]) => a.map((one, i) => one - b[i]!).find((gap) => gap) ?? 0;
const isWithin = (a: number[], most: number[]) => a.every((one, i) => one <= most[i]!);

export type Named = { key: TemperKey; day: Day };

/** Whether one of the other plans that work does more of what the name of this one says. */
export function isOutdone(real: Day, mine: Named, all: readonly Named[]): boolean {
  const own = shortOf(real, mine);
  return rivalsOf(real, mine, all).some((short) => compare(short, own) < 0);
}
/** Why a plan is not what its name says, next to the others, or null when it is. Only how few people it takes needs the others. */
export function promiseBeside(real: Day, mine: Named, all: readonly Named[]): string | null {
  if (mine.key !== "quiet") return promise(mine.key, real, mine.day);
  return isOutdone(real, mine, all) ? "Another plan asks fewer people." : null;
}

/** Whether any day we know of does more of what the name says. When none does, no plan that is still being made will either. */
export function canBeOutdone(real: Day, mine: Named): boolean {
  const [before, day] = granted(real, mine.day) as [Day, Day];
  const own = shortOf(before, { key: mine.key, day });
  return candidates(before, considerate(before)).some(({ more }) => compare(SHORT[mine.key](more), own) < 0);
}
const shortOf = (real: Day, { key, day }: Named) => SHORT[key](measure(real, day));
const rivalsOf = (real: Day, mine: Named, all: readonly Named[]) =>
  all
    .filter((one) => one !== mine && !troubles(one.day, real).length)
    .map(({ day }) => shortOf(real, { key: mine.key, day }));

/** So many are tried out with the levers. After these every one is worse than the one before. */
const MOST = 24;
/**
 * A plan for a name that is outdone: none of the others does more of what it says, and it outdoes none of them at theirs.
 * When there is no such day, it is the plan of whoever does the most of it, and then two of them agree. Null when the name is
 * true already.
 */
export function outdoing(real: Day, mine: Named, all: readonly Named[]): Plan | null {
  const others = all.filter((one) => one !== mine && !troubles(one.day, real).length);
  const rivals = rivalsOf(real, mine, all),
    own = shortOf(real, mine);
  if (!rivals.length) return null;
  const ideal = own.map((_, i) => Math.min(...rivals.map((short) => short[i]!)));
  if (isWithin(own, ideal)) return null;
  // Whoever is outdone by somebody else gets a better plan too, so nobody has to mind them.
  const held = others.filter((one) => !isOutdone(real, one, others));
  const find = (isGood: (short: number[]) => boolean): Plan | null => {
    const [before, ...known] = granted(real, ...others.map(({ day }) => day)) as [Day, ...Day[]];
    for (const way of waysOf(before, mine.key, known, (more) => isGood(SHORT[mine.key](more)))) {
      const made = asAsked(real, before, way),
        fresh = made && { key: mine.key, day: made.day };
      if (!fresh || !isGood(shortOf(real, fresh))) continue;
      if (held.every((one) => !isOutdone(real, one, [one, fresh]))) return made;
    }
    return null;
  };
  const best = find((short) => isWithin(short, ideal));
  if (best || !isOutdone(real, mine, all)) return best;
  const [least] = rivals.toSorted(compare) as [number[]];
  const other = others.find((one) => !compare(shortOf(real, { key: mine.key, day: one.day }), least))!;
  return find((short) => compare(short, least) <= 0) ?? replay(real, other.day);
}

/** Days that do as much of it. Those that nobody has come first, and then what suits the temper. */
function* waysOf(
  before: Day,
  key: TemperKey,
  known: readonly Day[],
  isGood: (more: Measure) => boolean,
): Generator<Plan> {
  const temper = TEMPERS.find((one) => one.key === key)!,
    trim = trimmer(before);
  const most = Math.min(...known.map((day) => measure(before, day).gaveUpBig));
  const found = candidates(before, considerate(before))
    .filter(({ more }) => more.gaveUpBig <= most && isGood(more))
    .map(({ day, more }) => ({
      day,
      isFalse: +!temper.keeps(more),
      isOld: +known.some((other) => isAlike(before, day, other)),
      cost: temper.weigh(more),
    }))
    .sort((a, b) => a.isFalse - b.isFalse || a.isOld - b.isOld || a.cost - b.cost)
    .slice(0, MOST);
  // Fewest messages is only true next to the others, and that is what `isGood` looks at.
  const isTrue = (day: Day) => key === "quiet" || !promise(key, before, day);
  for (const { day } of found) {
    // The levers have the last word, also on whether it still works when they made it.
    const whole = replay(before, day);
    if (!whole || troubles(whole.day, before).length) continue;
    const mayFail = !isTrue(whole.day);
    yield trim(whole, temper, (less) => isGood(measure(before, less.day)) && (mayFail || isTrue(less.day)));
  }
}
