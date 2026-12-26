import { favoursOf, isPartOf } from "../favours.ts";
import { originOf } from "../parts.ts";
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
const firsts = new WeakMap<Day, Day>();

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

function lookFor(day: Day, asked: Wish[]): Hopes {
  const isOpen = (wishes: Wish[], lost: Lost) => rescue(wished(day, wishes), lost, FEW_STEPS) !== null;
  if (isOpen(asked, NOTHING)) return { wishes: asked, lost: NOTHING, rivals: NOTHING };
  const plain = wished(day, []),
    lost = rescue(plain, NOTHING, FEW_STEPS) === null ? givenUp(plain) : NOTHING;
  const works = (wishes: Wish[]) => isOpen(wishes, lost);
  // Dinner with Jo can't stay as it is. Then it is off, and still nobody asks Jo for anything.
  const all = asked.map((one) =>
    works([one]) ? one : (calledOff(day, one).find((less) => works([less])) ?? one),
  );
  if (works(all)) return { wishes: all, lost, rivals: NOTHING };

  // One that is too much, or a little too much.
  const isHelped = (one: Wish) => one.kind === "spare" && favoursOf(day, one.who, all).length > 0;
  const without = (which: (one: Wish) => boolean) =>
    all.flatMap((one, i) => (which(one) ? [all.toSpliced(i, 1)] : []));
  const withSofter = (which: (one: Wish) => boolean) =>
    all.flatMap((one, i) => (which(one) && softer(one).length ? [all.toSpliced(i, 1, ...softer(one))] : []));
  // Whoever is not to be asked any more goes before a thing that stays where it is.
  const instead = [
    ...all.flatMap((one, i) => calledOff(day, one).map((less) => all.toSpliced(i, 1, less))),
    ...withSofter(({ kind }) => kind !== "spare"),
    ...without(({ kind }) => kind !== "spare"),
    ...without((one) => one.kind === "spare" && !isHelped(one)),
    ...withSofter(isHelped),
    ...without(isHelped),
  ];
  const found = instead.find(works) ?? asManyAsGo(day, all, works);
  const left = all.filter((one) => !found.includes(one));
  return {
    wishes: found,
    lost,
    rivals: new Set(all.length > 1 ? left.filter((one) => works([one])).map(({ key }) => key) : []),
  };
}

/** Every wish that still goes with the ones before it. */
function asManyAsGo(day: Day, all: Wish[], works: (wishes: Wish[]) => boolean): Wish[] {
  const kept: Wish[] = [];
  for (const one of all)
    for (const more of [[one], ...calledOff(day, one).map((less) => [less]), softer(one)])
      if (more.length && works([...kept, ...more])) {
        kept.push(...more);
        break;
      }
  return kept;
}

/** The same word about somebody, with one more of the things they are part of off, and at last with all of them. */
function calledOff(day: Day, wish: Wish): Wish[] {
  if (wish.kind !== "spare") return [];
  const { off = [] } = wish;
  const theirs = day.things.filter((one) => isPartOf(day, one, wish.who)).map(({ key }) => originOf(key)),
    more = [...new Set(theirs)].filter((key) => !off.includes(key));
  const all = more.length > 1 ? [more] : [];
  return [...more.map((key) => [key]), ...all].map((keys) => ({ ...wish, off: [...off, ...keys] }));
}

/** Lunch can't stay at one, but there can be lunch. Nobody but Jo can stay with Leo, but nobody asks Jo for more. */
function softer(wish: Wish): Wish[] {
  if (wish.kind === "spare") return wish.asIs ? [] : [{ ...wish, asIs: true }];
  return wish.kind === "keep" && wish.what.length > 1 && wish.what.includes("today")
    ? [{ ...wish, what: ["today"] }]
    : [];
}

/** The day before and after, as they are when every wish that can come true has. */
export function granted(before: Day, ...others: Day[]): Day[] {
  if (!before.wishes?.length) return [before, ...others];
  const { wishes } = possible(before);
  // The same day before gives the same object, so whatever is known about it does not have to be found out again.
  let first = firsts.get(before);
  if (!first) firsts.set(before, (first = wished(before, wishes)));
  return [first, ...others.map((day) => (day === before ? first : wished(day, wishes)))];
}
