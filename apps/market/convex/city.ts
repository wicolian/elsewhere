// Between the tables and the simulator. `load` reads a city through ctx.db, `save` writes back only what changed.
// Both work the same in reality and in a world, because ctx.db does.
import type { CityState, IsleId, Order, PerIsle } from "market-sim";
import { compareValues } from "convex/values";
import type { Value } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

type Read = Pick<QueryCtx, "db">;
type Write = Pick<MutationCtx, "db">;
export type Part = "riders" | "orders" | "stalls" | "links";
const EVERY_PART: Part[] = ["riders", "orders", "stalls", "links"];

/** Orders stay on the map this many market minutes after they finish. After that only their numbers remain. */
const SHOWN_MIN = 6;

export const stillShown = ({ doneAt }: Order, minute: number) => doneAt === null || doneAt > minute - SHOWN_MIN;

export type Loaded = {
  row: Doc<"cities">; state: CityState;
  isles: Doc<"isles">[]; dispatch: Doc<"dispatch">; rows: { [P in Part]: Doc<P>[] };
};

/** A row without the parts only the database cares about. */
export const bare = <T extends { _id: unknown; _creationTime: number; city: unknown }>({ _id, _creationTime, city, ...rest }: T) => rest;

/** Read a city. A lever that needs only the links reads only the links. Orders that have finished are never read. */
export async function load(ctx: Read, row: Doc<"cities">, parts: Part[] = EVERY_PART): Promise<Loaded> {
  const city = row._id;
  const read = async <P extends Part>(part: P, rows: () => Promise<Doc<P>[]>) => (parts.includes(part) ? rows() : []);
  const [isles, dispatch, riders, orders, stalls, links] = await Promise.all([
    ctx.db.query("isles").withIndex("by_city", (q) => q.eq("city", city)).collect(),
    ctx.db.query("dispatch").withIndex("by_city", (q) => q.eq("city", city)).first(),
    read("riders", () => ctx.db.query("riders").withIndex("by_city", (q) => q.eq("city", city)).collect()),
    read("orders", () => ctx.db.query("orders").withIndex("by_city_done", (q) => q.eq("city", city).eq("doneAt", null)).collect()),
    read("stalls", () => ctx.db.query("stalls").withIndex("by_city", (q) => q.eq("city", city)).collect()),
    read("links", () => ctx.db.query("links").withIndex("by_city", (q) => q.eq("city", city)).collect()),
  ]);
  if (!dispatch) throw new Error(`City ${city} has no dispatch row`);
  const { minute, cash, storm, seed, tally } = row;
  const by = (field: "fee" | "promise" | "pausedUntil" | "patience") =>
    Object.fromEntries(isles.map((isle) => [isle.isle, isle[field]])) as PerIsle;
  return {
    row, isles, dispatch, rows: { riders, orders, stalls, links },
    state: {
      city: { minute, cash, storm, seed, tally },
      rules: { batch: dispatch.batch, pick: dispatch.pick, fee: by("fee"), promise: by("promise"), pausedUntil: by("pausedUntil"), patience: by("patience") },
      riders: riders.map((row) => bare(row)), orders: orders.map((row) => bare(row)), stalls: stalls.map((row) => bare(row)), links: links.map((row) => bare(row)),
    },
  };
}

/** The fields of `next` that differ from the stored row, or null when there are none. */
function changes(before: object, next: object): Record<string, Value> | null {
  const changed = Object.entries(next).filter(([field, value]) => compareValues(value, (before as Record<string, Value>)[field]) !== 0);
  return changed.length ? Object.fromEntries(changed) : null;
}

/** Write what is different between the loaded city and `after`, field by field, so a merge can compare field by field too. */
export async function save(ctx: Write, { row, isles, dispatch, rows }: Loaded, after: CityState) {
  const { batch, pick, ...byIsle } = after.rules;
  const orders = changes(dispatch, { batch, pick });
  if (orders) await ctx.db.patch("dispatch", dispatch._id, orders);
  for (const isle of isles) {
    const patch = changes(isle, Object.fromEntries(Object.entries(byIsle).map(([field, values]) => [field, values[isle.isle as IsleId]])));
    if (patch) await ctx.db.patch("isles", isle._id, patch);
  }
  for (const part of EVERY_PART) {
    const old = new Map<string, Doc<Part>>(rows[part].map((doc) => [doc.key, doc]));
    for (const item of after[part]) {
      const was = old.get(item.key);
      const patch = was && changes(was, item);
      if (!was) await ctx.db.insert(part, { city: row._id, ...item } as never);
      else if (patch) await ctx.db.patch(part, was._id as Id<Part>, patch);
      old.delete(item.key);
    }
    for (const gone of old.values()) await ctx.db.delete(part, gone._id as Id<Part>);
  }
}

/** Save after time has passed: also move the clock, and skip the orders that came and went unseen. */
export async function saveTime(ctx: Write, loaded: Loaded, after: CityState, clock: { realAt: number; awake: boolean }) {
  const { minute, cash, storm, tally } = after.city;
  await save(ctx, loaded, { ...after, orders: after.orders.filter((order) => stillShown(order, minute)) });
  await ctx.db.patch("cities", loaded.row._id, { minute, cash, storm, tally, ...clock });
}

/** Orders that finished in the last few minutes, still worth drawing. */
export const justFinished = async (ctx: Read, row: Doc<"cities">): Promise<Order[]> =>
  (await ctx.db.query("orders").withIndex("by_city_done", (q) => q.eq("city", row._id).gt("doneAt", row.minute - SHOWN_MIN)).collect()).map((order) => bare(order));

/** Drop finished orders that nobody can see any more. */
export async function forgetOldOrders(ctx: Write, city: Id<"cities">, minute: number) {
  const old = await ctx.db.query("orders")
    .withIndex("by_city_done", (q) => q.eq("city", city).gt("doneAt", null).lte("doneAt", minute - SHOWN_MIN)).take(500);
  for (const order of old) await ctx.db.delete("orders", order._id);
}
