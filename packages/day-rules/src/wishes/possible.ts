import { NOTHING } from "../plan/lost.ts";
import type { Lost } from "../plan/lost.ts";
import { FEW_STEPS, givenUp, rescue } from "../plan/rescue.ts";
import type { Day, Wish } from "../types.ts";
import { wished } from "./wished.ts";

/**
 * The wishes that can come true together, the things that nobody can do today, wishes or not, and the keys of the wishes
 * that could come true if it were not for the others.
 */
type Hopes = { wishes: Wish[]; lost: Lost; rivals: ReadonlySet<string> };
const known = new WeakMap<Day, Hopes>();

/**
 * As many of their wishes as can come true on one day. When not all of them can, a thing that can't stay as it is may still
 * happen today, and then the fewest possible are left out. A day that is lost anyway loses nothing more for the sake of one.
 */
export function possible(day: Day): Hopes {
  if (!day.wishes?.length) return { wishes: [], lost: NOTHING, rivals: NOTHING };
  let found = known.get(day);
  if (!found) known.set(day, (found = lookFor(day, day.wishes)));
  return found;
}

function lookFor(day: Day, all: Wish[]): Hopes {
  const isOpen = (wishes: Wish[], lost: Lost) => rescue(wished(day, wishes), lost, FEW_STEPS) !== null;
  if (isOpen(all, NOTHING)) return { wishes: all, lost: NOTHING, rivals: NOTHING };
  const plain = wished(day, []),
    lost = rescue(plain, NOTHING, FEW_STEPS) === null ? givenUp(plain) : NOTHING;
  const works = (wishes: Wish[]) => isOpen(wishes, lost);
  if (works(all)) return { wishes: all, lost, rivals: NOTHING };

  // One that is too much, or a little too much.
  const instead = [
    ...all.flatMap((one, i) => (softer(one).length ? [all.toSpliced(i, 1, ...softer(one))] : [])),
    ...all.map((_, i) => all.toSpliced(i, 1)),
  ];
  const found = instead.find(works) ?? asManyAsGo(all, works);
  const left = all.filter((one) => !found.includes(one));
  return {
    wishes: found,
    lost,
    rivals: new Set(all.length > 1 ? left.filter((one) => works([one])).map(({ key }) => key) : []),
  };
}

/** Every wish that still goes with the ones before it. */
function asManyAsGo(all: Wish[], works: (wishes: Wish[]) => boolean): Wish[] {
  const kept: Wish[] = [];
  for (const one of all)
    for (const more of [[one], softer(one)])
      if (more.length && works([...kept, ...more])) {
        kept.push(...more);
        break;
      }
  return kept;
}

/** Lunch can't stay at one, but there can be lunch. */
const softer = (wish: Wish): Wish[] =>
  wish.kind === "keep" && wish.what.length > 1 && wish.what.includes("today")
    ? [{ ...wish, what: ["today"] }]
    : [];

/** The day before and after, as they are when every wish that can come true has. */
export function granted(before: Day, ...others: Day[]): Day[] {
  if (!before.wishes?.length) return [before, ...others];
  const { wishes } = possible(before);
  return [before, ...others].map((day) => wished(day, wishes));
}
