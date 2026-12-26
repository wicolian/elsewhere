import { favoursOf, handed, isPartOf, ownerOf } from "../favours.ts";
import { originOf } from "../parts.ts";
import { FIRM, HOME } from "../types.ts";
import type { Block, Day, Firm, Minute, Thing, Wish } from "../types.ts";
import { clock, whoIn } from "../words.ts";

/** Until the next morning. */
const NIGHT_ENDS: Minute = 30 * 60;

const known = new WeakMap<Day, Map<string, Day>>();
/**
 * The day in which these wishes have come true: whoever wants to be home by five has to be there, and whoever is to be left
 * alone has said no. The planners know what to do with such a day, and need not know about wishes. The same object when
 * nothing about it is different, so a day without wishes is planned as it always was.
 */
export function wished(day: Day, wishes: readonly Wish[] = day.wishes ?? []): Day {
  if (!wishes.length && !day.wishes) return day;
  let days = known.get(day);
  if (!days) known.set(day, (days = new Map()));
  const id = JSON.stringify(wishes);
  let found = days.get(id);
  if (!found) days.set(id, (found = grant(day, wishes)));
  return found;
}

function grant(day: Day, wishes: readonly Wish[]): Day {
  const spared = new Set(wishes.flatMap((one) => (one.kind === "spare" ? [one.who] : [])));
  const people = day.people.map((one) =>
    spared.has(one.key) && !one.unasked ? { ...one, saidNo: true as const, unasked: true as const } : one,
  );
  const back = new Set(
    wishes.flatMap((one) => (one.kind === "spare" && !one.asIs ? favoursOf(day, one.who, wishes) : [])),
  );
  const things = day.things.map((one) => asWished(day, one, wishes, back.has(one)));
  // "It can wait" also holds for what everybody knows about an exam, so the rules have to go on hearing it.
  const waits = wishes.filter(({ kind }) => kind === "wait");
  const isSame = (all: readonly unknown[], old: readonly unknown[]) => all.every((one, i) => one === old[i]);
  const hours = wishes.flatMap(hoursOf);
  if (
    !hours.length &&
    isSame(people, day.people) &&
    isSame(things, day.things) &&
    waits.length === day.wishes?.length
  )
    return day;
  const { wishes: _, ...rest } = day;
  return {
    ...rest,
    people,
    things,
    blocks: [...day.blocks, ...hours],
    ...(waits.length ? { wishes: waits } : {}),
  };
}

/** The hours that a wish takes out of the day. */
function hoursOf(wish: Wish): Block[] {
  const block = { key: wish.key, who: "you" };
  if (wish.kind === "home")
    return [
      {
        ...block,
        from: wish.from,
        until: NIGHT_ENDS,
        where: HOME,
        why: `You want to be home by ${clock(wish.from)}`,
      },
    ];
  if (wish.kind === "free")
    return [
      {
        ...block,
        from: wish.from,
        until: wish.until,
        where: null,
        why: `You want ${clock(wish.from)} to ${clock(wish.until)} for yourself`,
      },
    ];
  return [];
}

/** One thing, twice asked for, is one thing: the rules know by that what has changed. */
const versions = new WeakMap<Thing, Map<string, Thing>>();
function asWished(day: Day, thing: Thing, wishes: readonly Wish[], isBack: boolean): Thing {
  const own = originOf(thing.key);
  let next = isBack ? withoutThem(day, thing, wishes) : thing;
  for (const wish of wishes) {
    const stays = whatStays(day, thing, wish);
    if (!stays.every((one) => next.firm.includes(one)))
      next = { ...next, firm: [...new Set([...next.firm, ...stays])] };
    if (wish.kind === "wait" && wish.thing === own && (next.weight > 1 || next.firm.includes("today")))
      next = { ...next, weight: 1, firm: next.firm.filter((one) => one !== "today") };
    if (wish.kind === "drive" && needsDriving(day, next))
      next = { ...next, ride: "lost", stuck: "You'd rather not drive" };
  }
  if (next === thing) return thing;
  let all = versions.get(thing);
  if (!all) versions.set(thing, (all = new Map()));
  const id = JSON.stringify([next.doer, next.weight, next.firm, next.ride, next.stuck]);
  if (!all.has(id)) all.set(id, next);
  return all.get(id)!;
}

/** What they can't change about it without breaking this wish. Another time or place is a question to whoever is in it. */
function whatStays(day: Day, thing: Thing, wish: Wish): readonly Firm[] {
  const own = originOf(thing.key);
  if (wish.kind === "keep") return wish.thing === own ? wish.what : [];
  if (wish.kind !== "spare" || !isPartOf(day, thing, wish.who)) return [];
  return wish.off?.includes(own) ? ["time", "place"] : FIRM;
}

/** What they only did as a favour is with whoever it belongs to again, and whoever they were to drive needs another way. */
function withoutThem(day: Day, thing: Thing, wishes: readonly Wish[]): Thing {
  const isSpared = (who: string | null | undefined) =>
    wishes.some((one) => one.kind === "spare" && !one.asIs && one.who === who);
  const own = isSpared(thing.doer) ? handed(thing, ownerOf(thing)) : thing;
  return isSpared(own.ride)
    ? { ...own, ride: "lost", stuck: `You'd rather not ask ${whoIn(day, own.ride!)}` }
    : own;
}

/** Somewhere you still have to go, and nobody has said how. */
export const needsDriving = (day: Pick<Day, "minute">, thing: Thing): boolean =>
  thing.doer === "you" &&
  thing.state === "on" &&
  thing.start > day.minute &&
  thing.where !== HOME &&
  thing.place !== "home" &&
  thing.place !== "online" &&
  thing.ride === undefined &&
  thing.stuck === null;

/** Only what they said can wait. That is about how much a thing counts, and holds whatever else can be done. */
export const eased = (day: Day): Day =>
  day.wishes
    ? wished(
        day,
        day.wishes.filter(({ kind }) => kind === "wait"),
      )
    : day;
