// Between the rows in the database and a `Day`, which is what the rules in `day-rules` work with.
import { changedRows, sayWish } from "day-rules";
import type { Day, Wish } from "day-rules";
import type { WithoutSystemFields } from "convex/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { worlds } from "./elsewhere";
import { minuteOf } from "./minute";

type Reader = Pick<QueryCtx, "db"> & { now?: () => number };
type Part = "people" | "things" | "blocks";
const PARTS = ["people", "things", "blocks"] as const;

/** Every row of one kind that belongs to a day. */
export const rowsOf = <T extends Part | "letters">(
  ctx: Pick<QueryCtx, "db">,
  table: T,
  day: Id<"days">,
): Promise<Doc<T>[]> =>
  ctx.db
    .query(table)
    .withIndex("by_day", (q) => q.eq("day" as never, day as never))
    .collect() as Promise<Doc<T>[]>;

export async function load(ctx: Reader, row: Doc<"days">): Promise<Day> {
  const [people, things, blocks] = await Promise.all([
    rowsOf(ctx, "people", row._id),
    rowsOf(ctx, "things", row._id),
    rowsOf(ctx, "blocks", row._id),
  ]);
  const typed = row.troubles?.filter(({ acts }) => acts).length ?? 0;
  const day: Day = {
    minute: minuteOf(row.midnight, ctx.now?.() ?? Date.now()),
    travel: row.travel,
    ...(row.usual === undefined ? {} : { usual: row.usual }),
    wrong: row.wrong,
    people: people.map(bare),
    things: things.map(bare),
    blocks: blocks.map(bare),
    ...(row.shocks.length + typed > 1 ? { several: true as const } : {}),
    ...(row.troubles?.length ? { troubles: row.troubles } : {}),
    ...(row.friend ? { friend: row.friend as Day["friend"] } : {}),
  };
  const isGone = (one: Wish) => "thing" in one && !day.things.some(({ key }) => key === one.thing);
  // A thing that stays is said with its hour, and that is the hour it has now.
  return row.wishes?.length
    ? {
        ...day,
        wishes: row.wishes.map((one) => ({ ...one, says: isGone(one) ? one.says : sayWish(day, one) })),
      }
    : day;
}

/** Write what is different, and only that. The rules hand back an untouched row as the very same object. */
export async function save(ctx: Pick<MutationCtx, "db">, row: Doc<"days">, before: Day, after: Day) {
  if (before.travel !== after.travel) await ctx.db.patch("days", row._id, { travel: after.travel });
  if (before.usual !== after.usual) await ctx.db.patch("days", row._id, { usual: after.usual });
  // Only `replies.ts` knows of a letter behind it. Whatever else went wrong is nobody's answer.
  if (before.wrong !== after.wrong)
    await ctx.db.patch("days", row._id, { wrong: after.wrong, wrongBy: undefined });
  if (before.wishes !== after.wishes) await ctx.db.patch("days", row._id, { wishes: after.wishes });
  if (before.troubles !== after.troubles) await ctx.db.patch("days", row._id, { troubles: after.troubles });
  if (before.friend !== after.friend) await ctx.db.patch("days", row._id, { friend: after.friend });
  const fresh = changedRows(before, after);
  for (const part of PARTS) {
    const changed = fresh[part];
    const kept = new Set(after[part].map(({ key }) => key));
    const gone = before[part].filter(({ key }) => !kept.has(key));
    if (!changed.length && !gone.length) continue;
    const ids = new Map((await rowsOf(ctx, part, row._id)).map((one) => [one.key, one._id]));
    for (const { key } of gone) await ctx.db.delete(ids.get(key)!);
    for (const one of changed) {
      const id = ids.get(one.key);
      if (id)
        await ctx.db.patch(id, {
          ...withoutExtras(before[part].find(({ key }) => key === one.key)!),
          ...one,
        });
      else await ctx.db.insert(part, { ...one, day: row._id } as WithoutSystemFields<Doc<typeof part>>);
    }
  }
}

/** The day as `load` finds it after this `save`, without reading it again: the rows in their old order, and new ones after them. */
export function asSaved(before: Day, after: Day): Day {
  const inOrder = <Row extends { key: string }>(old: readonly Row[], now: readonly Row[]): Row[] => {
    const place = new Map(old.map(({ key }, at) => [key, at]));
    const at = ({ key }: Row) => place.get(key) ?? old.length;
    return now.toSorted((a, b) => at(a) - at(b));
  };
  return {
    ...after,
    people: inOrder(before.people, after.people),
    things: inOrder(before.things, after.things),
    blocks: inOrder(before.blocks, after.blocks),
  };
}

/** A field that not every row has. When a row has one no longer, it must go from the database too. */
const EXTRAS = [
  "ride",
  "early",
  "sure",
  "whose",
  "about",
  "only",
  "met",
  "whole",
  "due",
  "ours",
  "can",
  "cannot",
  "off",
  "lifts",
  "far",
  "after",
  "taken",
  "within",
  "told",
  "tells",
  "way",
  "note",
] as const;
const withoutExtras = (row: object) =>
  Object.fromEntries(EXTRAS.filter((field) => field in row).map((field) => [field, undefined]));
/** A diff says null for what a row did not have. Only `whose` can also be null: a thing that was nobody's. */
const notThere = (field: string, from: unknown) =>
  from === null && EXTRAS.some((one) => one === field) ? undefined : from;

/** The day as it was before anybody changed anything in this copy: what the letters and the sentences compare with. */
export async function asItWas(ctx: QueryCtx & { world: { id: string } | null }, after: Day): Promise<Day> {
  if (!ctx.world) return after;
  const { changes } = await worlds.diff(ctx, ctx.world.id);
  const before = { ...after };
  for (const part of PARTS) {
    const mine = changes.filter(({ table }) => table === part);
    if (!mine.length) continue;
    const rows = new Map<string, unknown>(after[part].map((one) => [one.key, one]));
    for (const { op, fields, doc } of mine) {
      const now = doc as unknown as Doc<Part>;
      if (op === "added") rows.delete(now.key);
      else
        rows.set(
          now.key,
          bare({
            ...now,
            ...Object.fromEntries(
              Object.entries(fields).map(([field, { from }]) => [field, notThere(field, from)]),
            ),
          }),
        );
    }
    before[part] = [...rows.values()] as never;
  }
  return before;
}

function bare<Row extends { _id: unknown; _creationTime: number; day: Id<"days"> }>(
  row: Row,
): Omit<Row, "_id" | "_creationTime" | "day"> {
  const { _id, _creationTime, day, ...rest } = row;
  return rest;
}
