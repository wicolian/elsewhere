import type { City, CityState, Link, Order, Rider, Rules, Stall } from "./types.ts";

export type RowChanges = { city: City | null; rules: Rules | null; riders: Rider[]; orders: Order[]; stalls: Stall[]; links: Link[] };

/** The rows a caller has to write. run() and the levers hand back the same object for a row they did not change. */
export function changedRows(before: CityState, after: CityState): RowChanges {
  const fresh = <T>(old: readonly T[], now: readonly T[]): T[] => {
    const known = new Set(old);
    return now.filter((row) => !known.has(row));
  };
  return {
    city: after.city === before.city ? null : after.city,
    rules: after.rules === before.rules ? null : after.rules,
    riders: fresh(before.riders, after.riders), orders: fresh(before.orders, after.orders),
    stalls: fresh(before.stalls, after.stalls), links: fresh(before.links, after.links),
  };
}
