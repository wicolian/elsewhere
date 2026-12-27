import { kindOf } from "../kinds.ts";
import { fitTogether, room, travelBetween, troubles } from "../problems.ts";
import { HOME } from "../types.ts";
import type { Day, Minute, Thing } from "../types.ts";
import { isAction } from "../words.ts";

// The day somebody types is the day they had planned, so it works until they say what went wrong. Whatever we had to guess,
// how long a thing takes and how long the way there is, gives way to the times they wrote, as far as such a thing can. Nobody
// pitches for ten minutes: then the day shows the clash.

/** A thing on its way into the day, and which of its times nobody said. */
export type Row = {
  thing: Thing;
  guessed: { start: boolean; end: boolean; /** False when they said how long it takes. */ length?: boolean };
  /** It has only just come up, so nothing they had planned has made room for it. */
  isNew?: boolean;
};

const SHORTEST = 5,
  WORTH_IT = 30,
  HALF_A_DAY = 4 * 60,
  TWO_HOURS = 2 * 60,
  MORNING = 8 * 60,
  STEP = 15,
  EVENING = 17 * 60;
const MADE = /^(?:make|bake|cook|ice|decorate)\b/i;
const ALL_DAY =
  /\b(?:work|office|shift|school|uni|college|service|conference|offsite|studio|study|revision|training day)\b/i;

/** Work from 9 to 5 with a lunch and a meeting in it: the other things happen inside of it. */
const isAround = ({ thing }: Row, other: Thing) => {
  const minutes = thing.end - thing.start,
    kind = kindOf(thing.title);
  return (
    other !== thing &&
    other.doer === thing.doer &&
    kind?.weight !== 3 &&
    !thing.with.length &&
    (minutes >= HALF_A_DAY || (minutes >= TWO_HOURS && ALL_DAY.test(thing.title))) &&
    other.start >= thing.start &&
    other.start < thing.end &&
    other.end - other.start <= minutes / 2
  );
};

/** The rows and the travel time with which the day works, as far as that is up to us. */
export function fitted(
  rows: readonly Row[],
  day: Day,
  keyFor: (title: string, taken: readonly Thing[]) => string,
  /** What comes up on a day that is planned already does not politely go around the rest. That is the trouble with it. */
  { isTrouble = false } = {},
): { things: Thing[]; travel: Minute } {
  const others = (row: Row) =>
    [...day.things, ...all.filter((r) => !r.isNew || row.isNew).map((r) => r.thing)].filter(
      (t) => t !== row.thing && t.state === "on",
    );
  let all = rows.map((row) => ({ ...row }));
  for (const row of all) {
    if (!row.guessed.start) continue;
    const later = beginsLater(row.thing, others(row), day.travel),
      // Nobody bakes two dozen cupcakes in five minutes.
      isSaid = row.guessed.length === false || MADE.test(row.thing.title),
      isSqueezed =
        length(later) < (isSaid ? length(row.thing) : Math.min(STEP, length(row.thing))) ||
        // "The hinges before one", and the ferry goes at noon.
        others(row).some(
          (t) =>
            t.doer === later.doer &&
            t.firm.includes("time") &&
            !fitTogether(later, t) &&
            t.start < later.end &&
            t.end > later.start,
        );
    row.thing =
      (isSqueezed && !isTrouble && !row.isNew && row.thing.due
        ? inAGap(row.thing, others(row), day.travel, day.minute)
        : null) ?? (isSqueezed && isSaid ? row.thing : later);
  }
  // The shorter things first: a meeting ends in time for the next one, and only then work goes around it.
  for (const row of [...all].sort((a, b) => length(a.thing) - length(b.thing)))
    if (row.guessed.end && !row.isNew) row.thing = endsInTime(row, others(row), day.travel);
  if (!isTrouble)
    all = all.flatMap((row) =>
      goesAround(
        row,
        others(row).filter((t) => isAround(row, t)),
        day.travel,
      ),
    );

  const things: Thing[] = [];
  for (const { thing } of all) {
    const isPart = things.some((t) => t.key === thing.key);
    things.push(
      isPart
        ? { ...thing, key: keyFor(thing.title, [...day.things, ...rows.map((r) => r.thing), ...things]) }
        : thing,
    );
  }
  const isNew = (thing: Thing) => all.some((r) => r.isNew && r.thing === thing);
  return {
    things,
    travel: travelFor({ ...day, things: [...day.things, ...things.filter((thing) => !isNew(thing))] }),
  };
}

const length = (thing: Thing) => thing.end - thing.start;

/** "Phone the repair man before 5" with the bank at half past four: they do it before, where there is room for all of it. */
function inAGap(thing: Thing, others: readonly Thing[], travel: Minute, now: Minute): Thing | null {
  // It is half past nine and he has to be fetched by eleven: nobody did that at a quarter past eight.
  const earliest = Math.max(kindOf(thing.title)?.hours[0] ?? MORNING, now),
    minutes = length(thing);
  const hers = others.filter((t) => t.doer === thing.doer && !t.light);
  for (let end = thing.end; end - minutes >= earliest; end -= STEP) {
    const at = { ...thing, start: end - minutes, end };
    const isTaken = hers.some(
      (t) =>
        t.start < end + travelBetween({ travel }, at, t) &&
        t.end + travelBetween({ travel }, t, at) > at.start,
    );
    if (!isTaken) return at;
  }
  return null;
}

/** "Return the books before 2" can begin when the thing before it is over. */
function beginsLater(thing: Thing, others: readonly Thing[], travel: Minute): Thing {
  // "Work til 5" with something to pick up at four: that is in the middle of it, and work does not begin after it.
  const isLong = !thing.due && length(thing) >= HALF_A_DAY;
  const before = others
    .filter(
      (t) =>
        t.doer === thing.doer &&
        !t.light &&
        !(isLong && t.start > thing.start) &&
        t.end <= thing.end &&
        t.end + travelBetween({ travel }, t, thing) > thing.start,
    )
    .sort((a, b) => b.end - a.end)[0];
  return before
    ? {
        ...thing,
        start: Math.min(before.end + travelBetween({ travel }, before, thing), thing.end - SHORTEST),
      }
    : thing;
}

/** At 8:45 the reception is a desk, and not a party. Then nobody knows how long it takes. */
const isTooEarly = ({ title, start }: Thing) => start < (kindOf(title)?.hours[0] ?? 0);
/** The photos are taken where the wedding was. */
const isWhereItWas = ({ title }: Thing) => /^(?:the )?(?:group |family )?photos\b/i.test(title);

function endsInTime(row: Row, others: readonly Thing[], travel: Minute): Thing {
  const { thing } = row;
  const next = others
    .filter(
      (t) =>
        t.doer === thing.doer &&
        t.start > thing.start &&
        !fitTogether(thing, t) &&
        !(isAround(row, t) && fitTogether({ ...thing, light: true }, t)),
    )
    .sort((a, b) => a.start - b.start)[0];
  if (!next) return thing;
  const way = isWhereItWas(next) ? 0 : travelBetween({ travel }, thing, next),
    inTime = Math.max(next.start - way, thing.start + SHORTEST);
  if (isTooEarly(thing)) return { ...thing, end: Math.min(thing.end, inTime) };
  // Half a pitch is no pitch. When it takes less than that to be in time, the two clash, and they have to see it.
  const least = thing.start + Math.ceil(length(thing) / 2);
  if (next.start - Math.ceil(way / 2) < least) return thing;
  return { ...thing, end: Math.min(thing.end, Math.max(inTime, least)) };
}

const isOutOfWork = (one: Thing) =>
  one.start >= EVENING && ["food", "party", "stage"].includes(one.place) && length(one) >= WORTH_IT * 2;

/** A stand-up fits into a day at the office. For the dentist you leave, and come back. */
function goesAround(row: Row, inside: readonly Thing[], travel: Minute): Row[] {
  const { thing } = row;
  if (!inside.length || thing.light) return [row];
  const away = inside
    .filter((t) => !fitTogether({ ...thing, light: true }, t))
    .sort((a, b) => a.start - b.start);
  // Nor does anybody sleep in two halves around a school run. Somebody else may go.
  if (/^(?:sleep|nap)\b/i.test(thing.title)) return [row];
  // Nobody leaves the restaurant for a birthday dinner in the middle of the evening shift. That is what they have to sort out.
  if (
    /\b(?:shift|restaurant|bar|pub|caf[eé]|hotel|hospital|clinic|ward|shop|store|warehouse)\b/i.test(
      thing.title,
    ) &&
    away.some(isOutOfWork)
  )
    return [row];
  // The cafe is open until four, whoever is in it. With a football final at half past three somebody has to stay.
  if (
    /\b(?:caf[eé]|shop|store|bakery|restaurant|bar|pub|salon|fair|market|festival)\b/i.test(thing.title) &&
    !row.guessed.end &&
    away.some(
      (t) =>
        t.firm.includes("today") &&
        t.firm.includes("time") &&
        t.end + travelBetween({ travel }, t, thing) > thing.end - WORTH_IT,
    )
  )
    return [{ ...row, thing: { ...thing, light: inside.length > away.length } }];
  // Whoever has a shift from one hour to another is there for all of it. Nobody leaves the ward to let a landlord in.
  if (/\b(?:shift|service)\b/i.test(thing.title) && !row.guessed.start && !row.guessed.end && away.length)
    return [row];
  // They said when it begins, and something else begins just then. That is a clash, and not for us to hide.
  if (!row.guessed.start && row.guessed.end && away[0] && away[0].start <= thing.start) return [row];
  const parts: { start: Minute; end: Minute }[] = [];
  let start = thing.start;
  for (const t of away) {
    const there = travelBetween({ travel }, thing, t);
    parts.push({ start, end: t.start - there });
    start = Math.max(start, t.end + there);
  }
  parts.push({ start, end: thing.end });
  const worth = parts.filter((p) => p.end - p.start >= WORTH_IT);
  if (!worth.length) return [row];
  return worth.map((part) => ({
    ...row,
    thing: {
      ...thing,
      ...part,
      light: inside.some((t) => !away.includes(t) && t.start < part.end && t.end > part.start),
    },
  }));
}

/** On a day at home a meeting is a call. */
export const fromHome = (thing: Thing, all: readonly Thing[]): Thing =>
  thing.place === "work" &&
  !isAction(thing.title) &&
  all.some(
    (t) =>
      t !== thing &&
      t.where === HOME &&
      kindOf(t.title)?.words.includes("work") &&
      t.start <= thing.start &&
      t.end >= thing.end,
  )
    ? { ...thing, place: "online", where: "Online" }
    : thing;

/** Nobody said how long the way is, so it is never longer than the time they gave themselves. After bad news it is what it is. */
function travelFor(day: Day): Minute {
  if (day.wrong !== null) return day.travel;
  const short = troubles({ ...day, blocks: [] })
    .filter((t) => t.kind === "travel")
    .map(({ things: [a, b] }) => room(a!, b!));
  return Math.max(0, Math.min(day.travel, ...short));
}
