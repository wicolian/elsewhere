// Between the rows in the database and a `Day`, which is what the rules in `day-rules` work with.
import type { Day } from "day-rules";
import type { WithoutSystemFields } from "convex/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { worlds } from "./elsewhere";

type Reader = Pick<QueryCtx, "db"> & { now?: () => number };
type Part = "people" | "things" | "blocks";
const PARTS = ["people", "things", "blocks"] as const;

export const minuteOf = (row: Pick<Doc<"days">, "midnight">, now: number) => Math.floor((now - row.midnight) / 60_000);

/** Every row of one kind that belongs to a day. */
export const rowsOf = <T extends Part | "letters">(ctx: Pick<QueryCtx, "db">, table: T, day: Id<"days">): Promise<Doc<T>[]> =>
  ctx.db.query(table).withIndex("by_day", (q) => q.eq("day" as never, day as never)).collect() as Promise<Doc<T>[]>;

export async function load(ctx: Reader, row: Doc<"days">): Promise<Day> {
  const [people, things, blocks] = await Promise.all([
    rowsOf(ctx, "people", row._id), rowsOf(ctx, "things", row._id), rowsOf(ctx, "blocks", row._id),
  ]);
  return {
    minute: minuteOf(row, ctx.now?.() ?? Date.now()), travel: row.travel, wrong: row.wrong,
    people: people.map(bare), things: things.map(bare), blocks: blocks.map(bare),
  };
}

/** Write what is different, and only that. The rules hand back an untouched row as the very same object. */
export async function save(ctx: Pick<MutationCtx, "db">, row: Doc<"days">, before: Day, after: Day) {
  if (before.travel !== after.travel || before.wrong !== after.wrong)
    await ctx.db.patch("days", row._id, { travel: after.travel, wrong: after.wrong });
  for (const part of PARTS) {
    const was = new Map<string, unknown>(before[part].map((one) => [one.key, one]));
    const changed = after[part].filter((one) => was.get(one.key) !== one);
    const kept = new Set(after[part].map(({ key }) => key));
    const gone = before[part].filter(({ key }) => !kept.has(key));
    if (!changed.length && !gone.length) continue;
    const ids = new Map((await rowsOf(ctx, part, row._id)).map((one) => [one.key, one._id]));
    for (const { key } of gone) await ctx.db.delete(ids.get(key)!);
    for (const one of changed) {
      const id = ids.get(one.key);
      if (id) await ctx.db.patch(id, one);
      else await ctx.db.insert(part, { ...one, day: row._id } as WithoutSystemFields<Doc<typeof part>>);
    }
  }
}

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
      else rows.set(now.key, bare({ ...now, ...Object.fromEntries(Object.entries(fields).map(([field, { from }]) => [field, from])) }));
    }
    before[part] = [...rows.values()] as never;
  }
  return before;
}

function bare<Row extends { _id: unknown; _creationTime: number; day: Id<"days"> }>(row: Row): Omit<Row, "_id" | "_creationTime" | "day"> {
  const { _id, _creationTime, day, ...rest } = row;
  return rest;
}

/** Two days with the same shape are the same day to whoever lives it. */
export const shapeOf = ({ things }: Day): string =>
  things
    .map(({ key, state, start, end, doer, place }) => (state === "on" ? [key, start, end, doer, place].join(" ") : `${key} ${state}`))
    .sort().join("\n");
