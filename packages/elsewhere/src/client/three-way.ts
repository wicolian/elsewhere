import type { Value } from "convex/values";
import type { Choice, Clash, Seen, Settle } from "./types.js";
import { fieldsOf, same, type Fields, type Row } from "./values.js";

// The rules of merging and refreshing, one row at a time. Nothing here touches a database.

/**
 * A row a world changed. `base` is what it was when the world opened, `null` on either side is no row. `read` means that
 * the app looked at it first, so a number in it may have been counted on from the old one.
 */
export type OwnRow = {
  table: string;
  id: string;
  doc: Row | null;
  base: Row | null;
  read: boolean;
  madeAt: number;
};

/** What to do to a row so that it becomes what the world made of it. */
export type Step = { op: "add"; row: Row } | { op: "change"; patch: Fields } | { op: "remove" };

/** What was chosen for a clash, if anything was. */
export type Choose = (clash: Clash) => Choice | undefined;
export const undecided: Choose = () => undefined;
/** An answer to a clash is about two values. With `seen` it only counts while they are still the ones that were shown. */
export const answers =
  (settle: Settle, seen?: Seen[]): Choose =>
  (clash) => {
    const isAsShown = ({ key, reality, world }: Seen) =>
      key === clash.key && same(reality, clash.reality) && same(world, clash.world);
    if (seen && !seen.some(isAsShown)) return undefined;
    return typeof settle === "function" ? settle(clash) : settle[clash.key];
  };

type Difference = [field: string, from: Value | undefined, to: Value | undefined];

/** Every field that differs, with a missing field as undefined. */
export function differences(from: Row | null, to: Row | null): Difference[] {
  const [a, b]: [Fields, Fields] = [from ? fieldsOf(from) : {}, to ? fieldsOf(to) : {}];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((field) => !same(a[field], b[field]))
    .map((field) => [field, a[field], b[field]]);
}

/**
 * Do both sides want the same? Ten are left, a world sells one and so does somebody in reality: both write nine, and
 * eight are left. So a number that was read first and then changed is never the same by luck.
 */
const agree = (
  { read }: OwnRow,
  was: Value | undefined,
  now: Value | undefined,
  want: Value | undefined,
): boolean => same(now, want) && !(read && hasNewNumber(was, want));

function hasNewNumber(was: Value | undefined, want: Value | undefined): boolean {
  if (isNumber(want)) return !same(was, want);
  if (typeof want !== "object" || want === null) return false;
  const [old, now] = [was ?? {}, want] as Fields[];
  return Object.keys(now!).some((key) => hasNewNumber(old![key], now![key]));
}
const isNumber = (value: unknown) => typeof value === "number" || typeof value === "bigint";

/** What both sides did to a number, one after the other. Undefined if this is not about numbers. */
function both(was: Value | undefined, now: Value | undefined, want: Value | undefined): Value | undefined {
  if (typeof now === "number" && typeof want === "number" && typeof (was ?? 0) === "number")
    return want + now - ((was ?? 0) as number);
  if (typeof now === "bigint" && typeof want === "bigint" && typeof (was ?? 0n) === "bigint")
    return want + now - ((was ?? 0n) as bigint);
  return undefined;
}

/** Compare what a row was at the fork, what it is `now` where the world came from, and what the world made of it. */
export function weigh(
  mine: OwnRow,
  now: Row | null,
  choose: Choose,
): { step: Step | null; clashes: Clash[] } {
  const { table, id, doc, base } = mine;
  const row = `${table}/${id}`;
  /** The two sides want different things for the whole row: whoever was chosen wins, and until then it is a clash. */
  const disagree = (why: Clash["why"], step: Step) => {
    const sides = { base: base as Value, reality: now as Value, world: doc as Value };
    const clash: Clash = { key: row, table, id, why, field: null, ...sides };
    const choice = choose(clash);
    if (choice === "world") return { step, clashes: [] };
    return { step: null, clashes: choice === "reality" ? [] : [clash] };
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
    const theirs = now[field];
    if (agree(mine, was, theirs, want)) continue;
    if (same(theirs, was)) {
      patch[field] = want;
      continue;
    }
    const sides = { base: was ?? null, reality: theirs ?? null, world: want ?? null };
    const clash: Clash = { key: `${row}/${field}`, table, id, field, ...sides, why: "both-changed" };
    const choice = choose(clash);
    const sum = choice === "both" ? both(was, theirs, want) : undefined;
    if (choice === "world") patch[field] = want;
    else if (sum !== undefined) patch[field] = sum;
    else if (choice !== "reality") clashes.push(clash);
  }
  return { step: Object.keys(patch).length > 0 ? { op: "change", patch } : null, clashes };
}

/**
 * The same row after a refresh. The world gets what is there `now`, with its own changes on top. Where both sides
 * changed something, `base` stays as it was, so it is still a clash. Two nulls mean the world changes nothing here.
 */
export function carryOver(mine: OwnRow, now: Row | null): { doc: Row | null; base: Row | null } {
  const { doc, base } = mine;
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
    if (!agree(mine, was, now[field], want)) next.base[field] = was;
  }
  return differences(next.base, next.doc).length === 0 ? nothing : next;
}
