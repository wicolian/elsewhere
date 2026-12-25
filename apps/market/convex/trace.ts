// A dream moves 36 riders for three hours. As plain numbers that is about 70 KB, as 16 bit integers about 15 KB.
import type { Trace } from "market-sim";

const KINDS = ["placed", "done", "late", "lost", "storm", "ferry"] as const;
/** Minutes keep a precision of 1/32, about 4 seconds of market time. */
const FINE = 32;

export type Packed = { legs: ArrayBuffer; marks: ArrayBuffer };

/** legs: rider, number of corners, then cell and minute for each. marks: minute, kind, cell. */
export function pack(trace: Trace): Packed {
  const legs: number[] = [];
  for (const [rider, ...corners] of trace.legs) {
    legs.push(rider!, corners.length / 2);
    corners.forEach((n, i) => legs.push(i % 2 ? Math.round(n * FINE) : n));
  }
  const marks = trace.marks.flatMap(([minute, kind, cell]) => [Math.round(minute * FINE), KINDS.indexOf(kind), cell]);
  return { legs: new Int16Array(legs).buffer, marks: new Int16Array(marks).buffer };
}

export function unpack(packed: Packed): Pick<Trace, "legs" | "marks"> {
  const legs: number[][] = [], marks: Trace["marks"] = [];
  const l = new Int16Array(packed.legs), m = new Int16Array(packed.marks);
  for (let i = 0; i < l.length; ) {
    const end = i + 2 + l[i + 1]! * 2;
    legs.push([l[i]!, ...Array.from(l.subarray(i + 2, end), (n, j) => (j % 2 ? n / FINE : n))]);
    i = end;
  }
  for (let i = 0; i < m.length; i += 3) marks.push([m[i]! / FINE, KINDS[m[i + 1]!]!, m[i + 2]!]);
  return { legs, marks };
}
