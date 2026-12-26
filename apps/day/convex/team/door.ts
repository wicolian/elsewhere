// The door of a made-up town. Its link is the key: whoever has it is in, and may do whatever anybody else in there may.
import { TEAM } from "day-rules";
import type { Day } from "day-rules";
import { v } from "convex/values";
import { checkVisitor, refuse } from "../access";
import type { Ctx } from "../access";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { atMost } from "../limits";
import { load } from "../rows";

export const CLOSED = "This town is not there any more. Open a new one.";
export const token = { town: v.string() };
export const guestKey = { ...token, visitor: v.string() };

/** The town behind a link, for real or in one of its own plans. A plan of another town opens for nobody. */
export async function townOf(ctx: Ctx, given: string): Promise<Doc<"towns">> {
  const town = await ctx.db
    .query("towns")
    .withIndex("by_token", (q) => q.eq("token", given))
    .unique();
  if (!town) refuse(CLOSED);
  const { meta } = (ctx.world ?? {}) as { meta?: { day?: string } | null };
  if (ctx.world && meta?.day !== town.day) refuse(CLOSED);
  return town;
}

export const guestOf = (ctx: Pick<QueryCtx, "db">, town: Id<"towns">, visitor: string) =>
  ctx.db
    .query("townGuests")
    .withIndex("by_visitor", (q) => q.eq("town", town).eq("visitor", visitor))
    .unique();

/** Somebody in the town presses something. That only ever happens for real. */
export async function enter(ctx: MutationCtx, given: { town: string; visitor: string }) {
  checkVisitor(given.visitor);
  const town = await townOf(ctx, given.town);
  const guest =
    (await guestOf(ctx, town._id, given.visitor)) ?? refuse("Come in first. Load the page again.");
  await atMost(ctx, "changePerTown", town._id, "That is a lot at once.");
  return { town, guest };
}

/** It is always the same minute of the morning there, so a link works tomorrow too. */
export const clockOf = (midnight: number) => () => midnight + TEAM.day.minute * 60_000;
export async function dayOf(
  ctx: Pick<QueryCtx, "db">,
  id: Id<"days">,
): Promise<{ row: Doc<"days">; day: Day }> {
  const row = (await ctx.db.get("days", id)) ?? refuse(CLOSED);
  return { row, day: await load({ db: ctx.db, now: clockOf(row.midnight) }, row) };
}

export const tell = (ctx: Pick<MutationCtx, "db">, town: Id<"towns">, by: number | null, says: string) =>
  ctx.db.insert("townNews", { town, by, says });
