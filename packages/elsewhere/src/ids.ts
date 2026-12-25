import type { Value } from "convex/values";

// A row gets its id when it is written for real. So what a world made has another one after the merge.

export const isObject = (value: unknown): value is Record<string, unknown> =>
  Object.prototype.toString.call(value) === "[object Object]";

/** Anything in a text that could be an id. They are longer than any word, and there are no two alike. */
const MAYBE_ID = /[0-9A-Za-z]{20,}/g;

/** A deep copy with every id in `ids` swapped for its new one: in values, in the keys of records and inside a text. */
export function rewrite<T>(value: T, ids: ReadonlyMap<string, string>): T {
  const text = (at: string) =>
    ids.size === 0 ? at : (ids.get(at) ?? at.replace(MAYBE_ID, (part) => ids.get(part) ?? part));
  const walk = (at: unknown): unknown =>
    typeof at === "string"
      ? text(at)
      : Array.isArray(at)
        ? at.map(walk)
        : isObject(at)
          ? Object.fromEntries(Object.entries(at).map(([key, inner]) => [text(key), walk(inner)]))
          : at;
  return walk(value) as T;
}

const NO_IDS: ReadonlyMap<string, string> = new Map();
export const copy = <T>(value: T): T => rewrite(value, NO_IDS);

const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9A-Za-z]{20,}$/.test(value);

/** Two answers to the same call: every id in the first that is another one at the same place in the second. */
export function* newIds(
  was: Value | undefined,
  now: Value | undefined,
): Generator<[old: string, now: string]> {
  if (isId(was) && isId(now)) {
    if (was !== now) yield [was, now];
  } else if (Array.isArray(was) && Array.isArray(now)) {
    for (const [n, one] of was.entries()) yield* newIds(one, now[n]);
  } else if (isObject(was) && isObject(now)) {
    for (const [key, one] of Object.entries(was)) yield* newIds(one as Value, now[key] as Value);
  }
}
