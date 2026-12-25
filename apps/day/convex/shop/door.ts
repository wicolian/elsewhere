// Everybody has a shop of their own, and this is its door.
import type { MutationCtx } from "convex-elsewhere";
import { v } from "convex/values";
import { refuse } from "../access";
import type { Ctx } from "../access";
import type { DataModel, Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export type Writing = MutationCtx<DataModel>;
export const visitor = { visitor: v.string() };
export const CLOSED = "This shop has closed. Load the page again for a new one.";

/** The shop of this browser, for real or in a copy of it. A copy opens for nobody but the visitor it was made for. */
export async function enter(ctx: Ctx, visitor: string): Promise<Doc<"shops">> {
  const shop = (await shopOf(ctx, visitor)) ?? refuse(CLOSED);
  const { meta } = (ctx.world ?? {}) as { meta?: { shop?: string } | null };
  if (ctx.world && meta?.shop !== shop._id) refuse(CLOSED);
  return shop;
}

export const shopOf = (ctx: Pick<QueryCtx, "db">, visitor: string) =>
  ctx.db
    .query("shops")
    .withIndex("by_visitor", (q) => q.eq("visitor", visitor))
    .unique();

export type ShopTable =
  "shopCustomers" | "shopOrders" | "shopInvoices" | "shopSubscriptions" | "shopMails" | "shopRefunds";
/** All rows of one kind. A shop is small, and never has more than a few dozen. */
export const all = <Table extends ShopTable>(
  ctx: Pick<QueryCtx, "db">,
  table: Table,
  shop: Id<"shops">,
): Promise<Doc<Table>[]> =>
  ctx.db
    .query(table as ShopTable)
    .withIndex("by_shop", (q) => q.eq("shop", shop))
    .collect() as Promise<unknown> as Promise<Doc<Table>[]>;

export async function customer(ctx: Pick<QueryCtx, "db">, shop: Id<"shops">, no: number) {
  const found = await ctx.db
    .query("shopCustomers")
    .withIndex("by_shop", (q) => q.eq("shop", shop).eq("no", no))
    .unique();
  return found ?? refuse(`There is no customer ${no}.`);
}
export const dollars = (amount: number) =>
  `$${Number.isInteger(amount) ? amount.toLocaleString("en-US") : amount.toFixed(2)}`;
export const count = (n: number, what: string, more = `${what}s`) => `${n} ${n === 1 ? what : more}`;
/** "Edda, Walter and Ann" */
export const list = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
