// Who may do what. A visitor is a random token the browser keeps. It is checked here and never sent back.
import { ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { worlds } from "./elsewhere";

type Ctx = Pick<QueryCtx, "db" | "runQuery"> & { world?: { id: string } | null };

/** Stop with a sentence the screen can show as it is. */
export function refuse(sentence: string): never {
  throw new ConvexError(sentence);
}

/** The city as this function sees it. A world only ever answers for the city it is a copy of. */
export async function cityOf(ctx: Ctx, id: Id<"cities">): Promise<Doc<"cities">> {
  if (ctx.world) {
    const world = await worlds.get(ctx, ctx.world.id);
    if ((world?.meta as { city?: string } | null)?.city !== id) refuse("That world belongs to another city.");
  }
  return (await ctx.db.get("cities", id)) ?? refuse("This city is gone. Start a new one.");
}

export async function owned(ctx: Ctx, id: Id<"cities">, visitor: string): Promise<Doc<"cities">> {
  const city = await cityOf(ctx, id);
  if (city.visitor !== visitor) refuse("Only the person who started this city can do that.");
  return city;
}

export function checkVisitor(visitor: string) {
  if (visitor.length < 16 || visitor.length > 64) refuse("That visitor token is not valid.");
}
