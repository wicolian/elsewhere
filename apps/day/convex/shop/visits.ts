// A visitor comes in and finds a shop of their own, and while they look around, other people go on buying.
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { mutation as plain } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { checkVisitor } from "../access";
import { internalMutation } from "../elsewhere";
import { atMostForAll } from "../limits";
import { all, shopOf, visitor } from "./door";
import { stock, THINGS, WALK_INS } from "./stock";
import { drop } from "./sweep";

/** The page says that it is still looked at more often than this. */
const LOOKING_MS = 45_000;
/** The first orders come quickly, the later ones take their time, and then it is evening. */
const nextIn = (came: number) => 5_000 + came * 2_000 + Math.random() * 4_000;
const ORDERS = 20;

/** Opens a shop, or the one that is still there. With `anew` it starts over. */
// elsewhere-ignore: nobody has a copy yet of a shop that is only just there
export const open = plain({
  args: { ...visitor, anew: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { visitor, anew = false }) => {
    checkVisitor(visitor);
    const old = await shopOf(ctx, visitor);
    if (old && !anew) {
      await look(ctx, old._id);
      return null;
    }
    await atMostForAll(ctx, "shop", visitor, {
      visitor: "That is a lot of new shops.",
      all: "That is all the shops we can open today.",
    });
    if (old) await drop(ctx, old._id);
    const now = Date.now(),
      shop = await ctx.db.insert("shops", { visitor });
    const { customers, orders, invoices, subscriptions } = stock(now);
    for (const row of customers) await ctx.db.insert("shopCustomers", { shop, ...row });
    for (const row of orders) await ctx.db.insert("shopOrders", { shop, ...row });
    for (const row of invoices) await ctx.db.insert("shopInvoices", { shop, ...row });
    for (const row of subscriptions) await ctx.db.insert("shopSubscriptions", { shop, ...row });
    await ctx.db.insert("shopVisits", { shop, at: now, next: 0, came: 0 });
    await look(ctx, shop);
    return null;
  },
});

/** Somebody is looking. If nobody was for a while, the orders begin again. */
// elsewhere-ignore: a visit is never part of a copy
export const here = plain({
  args: visitor,
  returns: v.null(),
  handler: async (ctx, { visitor }) => {
    const shop = await shopOf(ctx, visitor);
    if (shop) await look(ctx, shop._id);
    return null;
  },
});

async function look(ctx: MutationCtx, shop: Id<"shops">) {
  const visit = await visitOf(ctx, shop);
  if (!visit) return;
  const now = Date.now(),
    isQuiet = visit.next < now && visit.came < ORDERS;
  const next = isQuiet ? now + nextIn(visit.came) : visit.next;
  await ctx.db.patch("shopVisits", visit._id, { at: now, next });
  if (isQuiet) await ctx.scheduler.runAt(next, internal.shop.visits.order, { shop });
}
const visitOf = (ctx: Pick<MutationCtx, "db">, shop: Id<"shops">) =>
  ctx.db
    .query("shopVisits")
    .withIndex("by_shop", (q) => q.eq("shop", shop))
    .unique();

const pick = <One>(all: readonly One[]) => all[Math.floor(Math.random() * all.length)]!;

/** An order for real, from somebody on the list or somebody new. The copies that are open do not see it. */
export const order = internalMutation({
  args: { shop: v.id("shops") },
  handler: async (ctx, { shop }) => {
    const visit = await visitOf(ctx, shop);
    if (!visit || Date.now() - visit.at > LOOKING_MS) return;
    const customers = await all(ctx, "shopCustomers", shop),
      orders = await all(ctx, "shopOrders", shop);
    const strangers = WALK_INS.filter(([name]) => !customers.some((one) => one.name === name));
    const known = customers.filter(({ removed }) => removed === null);
    const at = Date.now();
    let no: number;
    if (strangers.length && (!known.length || Math.random() < 0.25)) {
      const [name, town] = pick(strangers);
      no = Math.max(0, ...customers.map((one) => one.no)) + 1;
      const email = `${name.split(" ")[0]!.toLowerCase()}@${town.replace(" ", "").toLowerCase()}.example`;
      const row = { shop, no, name, email, town, since: at, note: null, removed: null, into: null };
      await ctx.db.insert("shopCustomers", row);
    } else no = pick(known).no;
    const what = pick(Object.keys(THINGS) as (keyof typeof THINGS)[]);
    await ctx.db.insert("shopOrders", {
      ...{ shop, no: Math.max(...orders.map((one) => one.no)) + 1, customer: no, what, price: THINGS[what] },
      ...{ at, state: "waiting", refunded: 0 },
    });
    const came = visit.came + 1,
      next = at + nextIn(came);
    await ctx.db.patch("shopVisits", visit._id, { came, next });
    if (came < ORDERS) await ctx.scheduler.runAt(next, internal.shop.visits.order, { shop });
  },
});
