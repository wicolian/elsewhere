import type { Value } from "convex/values";
import type { Clash, Settle } from "./types.js";
import { fieldsOf, same, type Fields, type Row } from "./values.js";

// The rules of merging and refreshing, one row at a time. Nothing here touches a database.

/** A row a world changed. `base` is what it was when the world opened, `null` on either side is no row. */
export type OwnRow = { table: string; id: string; doc: Row | null; base: Row | null; madeAt: number };

/** What to do to a row so that it becomes what the world made of it. */
export type Step = { op: "add"; row: Row } | { op: "change"; patch: Fields } | { op: "remove" };

type Difference = [field: string, from: Value | undefined, to: Value | undefined];

/** Every field that differs, with a missing field as undefined. */
export function differences(from: Row | null, to: Row | null): Difference[] {
  const [a, b]: [Fields, Fields] = [from ? fieldsOf(from) : {}, to ? fieldsOf(to) : {}];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((field) => !same(a[field], b[field]))
    .map((field) => [field, a[field], b[field]]);
}

/** Compare what a row was at the fork, what it is `now` where the world came from, and what the world made of it. */
export function weigh(
  { table, id, doc, base }: OwnRow,
  now: Row | null,
  settle: Settle,
): { step: Step | null; clashes: Clash[] } {
  const row = `${table}/${id}`;
  /** The two sides want different things for the whole row: whoever was chosen wins, and until then it is a clash. */
  const disagree = (why: Clash["why"], step: Step) => {
    const clash: Clash = {
      key: row,
      table,
      id,
      why,
      field: null,
      base: base as Value,
      reality: now as Value,
      world: doc as Value,
    };
    if (settle[row] === undefined) return { step: null, clashes: [clash] };
    return { step: settle[row] === "world" ? step : null, clashes: [] };
  };

  if (!base) return { step: doc && { op: "add", row: doc }, clashes: [] };
  if (!doc) {
    if (!now) return { step: null, clashes: [] };
    if (same(now as Value, base as Value)) return { step: { op: "remove" }, clashes: [] };
    return disagree("removed-in-world", { op: "remove" });
  }
  const ours = differences(base, doc);
  if (ours.length === 0) return { step: null, clashes: [] };
  if (!now) return disagree("removed-in-reality", { op: "add", row: doc });

  const patch: Fields = {};
  const clashes: Clash[] = [];
  for (const [field, was, want] of ours) {
    if (same(now[field], want)) continue;
    const key = `${row}/${field}`;
    if (same(now[field], was) || settle[key] === "world") patch[field] = want;
    else if (settle[key] === undefined) {
      const sides = { base: was ?? null, reality: now[field] ?? null, world: want ?? null };
      clashes.push({ key, table, id, field, ...sides, why: "both-changed" });
    }
  }
  return { step: Object.keys(patch).length > 0 ? { op: "change", patch } : null, clashes };
}

/**
 * The same row after a refresh. The world gets what is there `now`, with its own changes on top. Where both sides
 * changed something, `base` stays as it was, so it is still a clash. Two nulls mean the world changes nothing here.
 */
export function carryOver({ doc, base }: OwnRow, now: Row | null): { doc: Row | null; base: Row | null } {
  const nothing = { doc: null, base: null };
  if (!base || same(now as Value, base as Value)) return { doc, base };
  const ours = differences(base, doc);
  if (!doc || !now) {
    const agreed = doc ? ours.length === 0 : !now;
    return agreed ? nothing : { doc, base };
  }
  const next = { doc: { ...now }, base: { ...now } };
  for (const [field, was, want] of ours) {
    next.doc[field] = want;
    if (!same(now[field], want)) next.base[field] = was;
  }
  return differences(next.base, next.doc).length === 0 ? nothing : next;
}
