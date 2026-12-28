import { isDoneBy } from "./due.ts";
import { isJob, isNamedIn } from "./fixed.ts";
import { whereYouAre } from "./here.ts";
import { isRide } from "./journey.ts";
import { comesFirst } from "./levers.ts";
import { nightEnds, nowIn } from "./now.ts";
import { canDoNothing } from "./problems.ts";
import { isJob as canKeepYou } from "./read/clause.ts";
import { HOME } from "./types.ts";
import type { Block, Day, Firm, Shock, Thing } from "./types.ts";
import { childIn, isLift, nameThing, personOf, upper } from "./words.ts";

/**
 * Fold a shock into the day. A shock told late starts late: nothing it brings begins in the past, or in the night before the day.
 * What somebody else moved has their time now, so you can't move it back.
 */
export function applyShock(day: Day, shock: Shock): Day {
  // A shift that began at 9 and takes longer still began at 9.
  const begins = new Map(day.things.map((t) => [t.key, t.start]));
  const goesOn = (m: Shock["move"][number]) => begins.get(m.thing) === m.start;
  const starts = [...shock.add, ...shock.move.filter((m) => !goesOn(m))].map((t) => t.start);
  const first = Math.min(...starts);
  const late = first < nightEnds(day) ? nowIn(day) - first : 0;
  const shift = <T extends { start: number; end: number }>(t: T): T =>
    late
      ? { ...t, start: t.start + late, end: Math.max(t.end, t.start + late + Math.min(t.end - t.start, 30)) }
      : t;

  const moves = new Map(shock.move.map((m) => [m.thing, goesOn(m) ? m : shift(m)]));
  const stuck = new Map(shock.stuck.map((s) => [s.thing, s.why])),
    rides = new Set(shock.rides),
    // The car is gone, and the bus is not.
    byBus = (t: Thing) => (rides.has(t.key) && !stuck.has(t.key) && t.stuck === null ? { ride: "bus" } : {}),
    isSlower = !!shock.rides?.length && shock.travel !== null && shock.travel > day.travel,
    gone = new Set(shock.gone);
  const after: Day = {
    ...day,
    travel: shock.travel ?? day.travel,
    ...(isSlower ? { usual: day.usual ?? day.travel } : {}),
    wrong: shock.says,
    ...(day.wrong !== null && day.wrong !== shock.says ? { several: true as const } : {}),
    blocks: [
      ...day.blocks,
      ...shock.blocks.map((b) =>
        late ? { ...b, from: b.from + late, until: Math.max(b.until, b.from + late) } : b,
      ),
      ...waits(day, shock, moves),
    ],
    things: [
      ...day.things.map((t) => {
        const to = moves.get(t.key),
          why = stuck.get(t.key);
        if (gone.has(t.key)) return { ...t, state: "off" as const, firm: [] };
        if (!to && why === undefined) return rides.has(t.key) && t.stuck === null ? { ...t, ...byBus(t) } : t;
        return {
          ...t,
          ...byBus(t),
          ...(to ? { start: to.start, end: to.end, ...hoursNow(day, t, to) } : {}),
          ...(why === undefined ? {} : { stuck: why }),
          ...(rides.has(t.key) && why !== undefined ? { ride: "lost" } : {}),
        };
      }),
      ...shock.add.map(shift).map((t) => onceFetched(day, t)),
    ]
      .filter((t) => !isSwallowed(day, moves, t))
      .map((t) => (moves.has(t.key) ? t : withoutThem(day, shock, atHomeInstead(day, shock, t)))),
  };
  // Every way takes longer now, also the one that begins where you are. Before, we can't know that you are not on your way already.
  const here = after.travel > day.travel ? whereYouAre({ ...after, travel: day.travel }) : null;
  return {
    ...after,
    blocks: here ? [...after.blocks, here] : after.blocks,
    things: after.things.map((t) => tooLate(after, moves, t)),
  };
}

/** What somebody else moved is then and at no other time. Only a deadline is still a deadline. */
function hoursNow(day: Day, was: Thing, to: { start: number; end: number }): Pick<Thing, "firm" | "due"> {
  const by = was.due?.begins ? to.start : to.end,
    // When it only takes longer, nobody waits any longer for it.
    // A shop that shuts at four does so whenever the cake is ready.
    due =
      was.due && !was.due.shuts && to.end !== was.end && to.start !== was.start
        ? { due: { ...was.due, by } }
        : {};
  // "Not ready till eleven": after eleven any hour will do.
  if (was.off && was.off.until === to.start)
    return { firm: was.firm.filter((what) => what !== "time"), ...due };
  return isDoneBy(was)
    ? { firm: was.firm, ...due }
    : isInExam(day, was, to)
      ? { firm: was.firm.filter((what) => what !== "time"), ...due }
      : { firm: [...new Set([...was.firm, ...firmOnce(day, was, to)])], ...due };
}

/**
 * They need you at work longer, or at other hours. That is the news itself, so not going is no way round it. Whatever else
 * belongs to a job stays only when you are in the middle of it: photos that take longer can still be left for tomorrow.
 */
function firmOnce(day: Day, was: Thing, to: { end: number }): Firm[] {
  const isKept = canKeepYou(was)
    ? to.end >= was.end
    : isJob(was) && was.start < nowIn(day) && to.end > was.end;
  return was.doer === "you" && isKept ? ["time", "today"] : ["time"];
}

/** They call you in at two, and you are in your exam until three. No boss gets you out of there, so you come when it is over. */
const isInExam = (day: Day, was: Thing, to: { start: number; end: number }) =>
  isJob(was) &&
  day.things.some(
    (one) =>
      one !== was &&
      one.state === "on" &&
      one.doer === was.doer &&
      one.weight === 3 &&
      (["time", "who", "today"] as const).every((what) => one.firm.includes(what)) &&
      one.start < to.end &&
      one.end > to.start,
  );

/** Work had a hole in it for the school run, and now they need you all day: the second half is in there already. */
function isSwallowed(
  day: Day,
  moves: ReadonlyMap<string, { start: number; end: number }>,
  half: Thing,
): boolean {
  if (moves.has(half.key) || !canKeepYou(half)) return false;
  return day.things.some(({ key, title, doer }) => {
    const now = moves.get(key);
    return (
      !!now && title === half.title && doer === half.doer && now.start <= half.start && now.end >= half.end
    );
  });
}

/** Your train leaves later, and what you wanted to do there in the meantime can't be. When it leaves earlier, the same is true at home. */
function waits(day: Day, shock: Shock, moves: ReadonlyMap<string, { start: number }>): Block[] {
  return day.things.flatMap((ride) => {
    const now = moves.get(ride.key)?.start ?? ride.start;
    if (now === ride.start || ride.state !== "on" || !isRide(ride)) return [];
    const from = Math.min(now, ride.start),
      until = Math.max(now, ride.start);
    return [ride.doer, ...ride.with].flatMap((who) =>
      who === null ||
      personOf(day, who)?.role === "desk" ||
      shock.blocks.some((b) => b.who === who && b.from <= from && b.until >= until)
        ? []
        : [{ key: `wait-${ride.key}-${who}`, who, from, until, where: ride.where, why: shock.says }],
    );
  });
}

/** The flight moved to an earlier time, and the packing is after it now. */
function tooLate(after: Day, moves: ReadonlyMap<string, unknown>, thing: Thing): Thing {
  if (thing.state !== "on" || thing.stuck !== null || thing.end <= after.minute) return thing;
  const next = comesFirst(after, thing, thing.start);
  return next && moves.has(next.key)
    ? { ...thing, stuck: `${upper(nameThing(next))} is before that.` }
    : thing;
}

/** "She is sick and I need to pick her up from school by 9:30": before that nobody looks after her at home. */
function onceFetched(day: Day, care: Thing): Thing {
  if (!care.key.startsWith("care-")) return care;
  const lift = day.things.find(
    ({ place, state, title }) =>
      place === "school" && state === "on" && /^(?:pick|collect|fetch|get) (?:him|her|them)\b/i.test(title),
  );
  const from = lift && lift.end + day.travel;
  return from && from > care.start && from < care.end ? { ...care, start: from } : care;
}

/** A child who is ill at home is not at school, so nobody brings or fetches them. */
function atHomeInstead(day: Day, { blocks }: Shock, thing: Thing): Thing {
  if (
    thing.place !== "school" ||
    thing.state !== "on" ||
    !(isLift(thing.title) || /\b(?:run|drop.?off|pick.?up)\b/i.test(thing.title))
  )
    return thing;
  const child = childIn(day, thing);
  if (
    !child ||
    !blocks.some(
      (b) => b.who === child.key && b.where === HOME && b.from <= thing.start && b.until >= thing.end,
    )
  )
    return thing;
  const what = /\b(?:drop|take|bring|run)\b/i.test(thing.title) ? "school run" : "pick-up";
  return {
    ...thing,
    state: "off",
    firm: thing.firm.filter((f) => f !== "today"),
    stuck: `${child.name} stays home, so there is no ${what}.`,
  };
}

/** When Sam can't come, nobody waits for Sam at the station. */
function withoutThem(day: Day, { blocks }: Shock, thing: Thing): Thing {
  if (thing.state !== "on" || !isLift(thing.title)) return thing;
  const missing = day.people.find(
    (p) =>
      p.role !== "you" &&
      thing.with.includes(p.key) &&
      isNamedIn(thing, p) &&
      blocks.some((b) => b.who === p.key && canDoNothing(b) && b.from <= thing.start && b.until >= thing.end),
  );
  return missing
    ? {
        ...thing,
        state: "off",
        firm: thing.firm.filter((f) => f !== "today"),
        stuck: `${missing.name} is not coming, so there is nobody to ${/^(?:drop|take|bring|drive)/i.test(thing.title) ? "bring" : "pick up"}.`,
      }
    : thing;
}
