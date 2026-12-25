import type { Value } from "convex/values";

// A row gets its id when it is written for real. So what a world made has another one after the merge.

export const isObject = (value: unknown): value is Record<string, unknown> =>
  Object.prototype.toString.call(value) === "[object Object]";

/** Anything in a text that could be an id. They are longer than any word, and there are no two alike. */
const MAYBE_ID = /[0-9A-Za-z]{20,}/g;

/** Keep the lengths so finding ids inside a word costs the same even with thousands of new rows. */
export class IdMap extends Map<string, string> {
  #lengths = new Set<number>();

  override set(id: string, replacement: string) {
    this.#lengths.add(id.length);
    return super.set(id, replacement);
  }

  inText = (word: string) => {
    let result = "";
    let start = 0;
    for (let i = 0; i < word.length; i++) {
      for (const length of this.#lengths) {
        if (i + length > word.length) continue;
        const found = this.get(word.slice(i, i + length));
        if (!found) continue;
        result += word.slice(start, i) + found;
        start = i + length;
        i = start - 1;
        break;
      }
    }
    return result + word.slice(start);
  };
}

/** A deep copy with every id in `ids` swapped for its new one: in values, in the keys of records and inside a text. */
export function rewrite<T>(value: T, ids: IdMap): T {
  const text = (at: string) =>
    ids.size === 0 ? at : (ids.get(at) ?? at.replace(MAYBE_ID, ids.inText));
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

const NO_IDS = new IdMap();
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
