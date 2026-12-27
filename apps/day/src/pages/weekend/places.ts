// Where things stand on the two days, in pixels. The hour says where, and things that would lie on top of each other make room.
import { DAY, FIRST, hourOf, dayOf, LAST } from "../../../convex/weekend/fit";
import { clock } from "day-rules";

export const LANE = 160,
  HEIGHT = 2 * LANE,
  /** Where the toys stand, from the top of their day. */
  GROUND = 82;
const EDGE = 36,
  /** Two toys at the same hour still show who they are. */
  APART = 34;

export const xOf = (at: number, width: number) =>
  EDGE + ((hourOf(at) - FIRST) / (LAST - FIRST)) * (width - 2 * EDGE);
export const yOf = (at: number) => dayOf(at) * LANE + GROUND;
/** The hour under a point. There is always one, so nothing can be dropped nowhere. */
export function atOf(x: number, y: number, width: number): number {
  const hour = Math.round(FIRST + ((x - EDGE) / (width - 2 * EDGE)) * (LAST - FIRST));
  return (y > LANE + 24 ? DAY : 0) + Math.min(LAST, Math.max(FIRST, hour)) * 60;
}
/** Boards are not all as wide. Between them, a finger is so far from the first hour to the last. */
export const shareOf = (x: number, width: number) => (x - EDGE) / (width - 2 * EDGE);
export const xAt = (share: number, width: number) => EDGE + share * (width - 2 * EDGE);
export const nudged = (at: number, days: number, hours: number) =>
  Math.min(1, Math.max(0, dayOf(at) + days)) * DAY + Math.min(LAST, Math.max(FIRST, hourOf(at) + hours)) * 60;

export const DAYS = ["Saturday", "Sunday"] as const;
export const hour = (at: number) => clock(at % DAY);
export const dayAndHour = (at: number) => `${DAYS[dayOf(at)]}, ${hour(at)}`;
export const upon = (at: number) => `on ${DAYS[dayOf(at)]}`;
export const onAt = (at: number) => `on ${DAYS[dayOf(at)]} at ${hour(at)}`;

type Wish = { x: number; half: number };
/** The nearest places to where they want to be in which none touches the next. They come and go in order. */
function apart(all: Wish[], low: number, high: number): number[] {
  let offset = 0;
  const offsets = all.map(({ half }, i) => (offset += i ? all[i - 1]!.half + half : 0));
  // Neighbours that are too close become one group, which stands around the middle of what they all want.
  const groups: { sum: number; count: number }[] = [];
  all.forEach(({ x }, i) => {
    let group = { sum: x - offsets[i]!, count: 1 };
    for (
      let last = groups.at(-1);
      last && last.sum / last.count > group.sum / group.count;
      last = groups.at(-1)
    ) {
      groups.pop();
      group = { sum: last.sum + group.sum, count: last.count + group.count };
    }
    groups.push(group);
  });
  const starts = groups.flatMap(({ sum, count }) => Array<number>(count).fill(sum / count));
  const first = low + (all[0]?.half ?? 0),
    last = high - offset - (all.at(-1)?.half ?? 0);
  return starts.map((start, i) => Math.max(first, Math.min(last, start)) + offsets[i]!);
}

export type Placed = {
  x: number;
  y: number;
  /** the name, from the middle of the toy */ tagX: number;
  row: 0 | 1;
};
type Standing = { id: string; name: string; at: number; isMoved: boolean; off: boolean };

/** A name is about this wide. It is a little generous, so that two never touch. */
const halfOf = ({ name }: Standing) => Math.max(name.length * 7.6, 44) / 2 + 3;

export function place(things: readonly Standing[], width: number): Map<string, Placed> {
  const placed = new Map<string, Placed>();
  for (const day of [0, 1]) {
    const all = things
      .filter(({ at }) => dayOf(at) === day)
      .sort(
        (a, b) =>
          a.at - b.at ||
          Number(a.off) - Number(b.off) ||
          Number(b.isMoved) - Number(a.isMoved) ||
          (a.id < b.id ? -1 : 1),
      );
    const xs = apart(
      all.map(({ at }) => ({ x: xOf(at, width), half: APART / 2 })),
      EDGE - APART / 2,
      width - EDGE + APART / 2,
    );
    const rows: number[][] = [[], []];
    const ends = [-Infinity, -Infinity];
    all.forEach((one, i) => {
      const start = xs[i]! - halfOf(one);
      const row = start >= ends[0]! ? 0 : start >= ends[1]! ? 1 : ends[0]! <= ends[1]! ? 0 : 1;
      rows[row]!.push(i);
      ends[row] = Math.max(ends[row]!, start) + 2 * halfOf(one);
    });
    rows.forEach((row, which) => {
      const names = apart(
        row.map((i) => ({ x: xs[i]!, half: halfOf(all[i]!) })),
        0,
        width,
      );
      row.forEach((i, j) =>
        placed.set(all[i]!.id, {
          x: xs[i]!,
          y: yOf(all[i]!.at),
          tagX: names[j]! - xs[i]!,
          row: which as 0 | 1,
        }),
      );
    });
  }
  return placed;
}
