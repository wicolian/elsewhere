// What a shop can do with its customers. Ordinary queries and mutations: you call them from the screen and the agents call
// them as tools. Not one line in here knows that there are copies.
import { v } from "convex/values";
import { refuse } from "../access";
import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { mutation, query } from "../elsewhere";
import { all, customer, enter, visitor } from "./door";
import { slow } from "./pace";
import { dollars, list } from "./words";

const LONGEST = 200;

/** The list on the screen: every customer, with everything that hangs on them. */
export const view = query({
  args: visitor,
  handler: async (ctx, { visitor }) => await listOf(ctx, (await enter(ctx, visitor))._id),
});
export type Listed = Awaited<ReturnType<typeof listOf>>[number];

export async function listOf(ctx: Pick<QueryCtx, "db">, shop: Id<"shops">) {
  const [customers, orders, invoices, subscriptions, mails, refunds] = await Promise.all([
    all(ctx, "shopCustomers", shop),
    all(ctx, "shopOrders", shop),
    all(ctx, "shopInvoices", shop),
    all(ctx, "shopSubscriptions", shop),
    all(ctx, "shopMails", shop),
    all(ctx, "shopRefunds", shop),
  ]);
  return customers.map(({ no, name, email, town, since, note, removed, into }) => {
    const mine = <Row extends { customer: number }>(rows: Row[]) => rows.filter((row) => row.customer === no);
    return {
      ...{ no, name, email, town, since, note, removed: removed !== null, into },
      orders: mine(orders).map(({ no, what, price, at, state, refunded }) => ({
        ...{ no, what, price, at, state, refunded },
      })),
      invoices: mine(invoices).map(({ no, amount, due, state }) => ({ no, amount, due, state })),
      subscription: mine(subscriptions).find(({ ended }) => ended === null) ?? null,
      mails: mine(mails).map(({ _id, text, state, at }) => ({ id: _id, text, state, at })),
      refunds: mine(refunds).map(({ _id, order, amount, state, at }) => ({
        ...{ id: _id, order, amount, state, at },
      })),
    };
  });
}

export const removeCustomers = mutation({
  args: { ...visitor, customers: v.array(v.number()) },
  returns: v.string(),
  handler: async (ctx, args) => {
    const shop = await enter(ctx, args.visitor);
    await slow(ctx, shop);
    const gone: string[] = [];
    for (const no of new Set(args.customers)) {
      const { _id, name, removed } = await customer(ctx, shop._id, no);
      if (removed !== null) continue;
      await ctx.db.patch("shopCustomers", _id, { removed: ctx.now() });
      gone.push(name);
    }
    return gone.length ? `Removed ${list(gone)}.` : "They were not on the list any more.";
  },
});

export const putBack = mutation({
  args: { ...visitor, customer: v.number() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const shop = await enter(ctx, args.visitor);
    await slow(ctx, shop);
    const { _id, name, removed, into } = await customer(ctx, shop._id, args.customer);
    if (into !== null) refuse(`${name} is one customer with number ${into} now.`);
    if (removed !== null) await ctx.db.patch("shopCustomers", _id, { removed: null });
    return `${name} is back on the list.`;
  },
});

/** Two entries for one person. Orders, invoices and subscriptions move over. */
export const mergeCustomers = mutation({
  args: { ...visitor, from: v.number(), into: v.number() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const shop = await enter(ctx, args.visitor);
    await slow(ctx, shop);
    if (args.from === args.into) refuse("That is one customer already.");
    const from = await customer(ctx, shop._id, args.from),
      into = await customer(ctx, shop._id, args.into);
    if (from.removed !== null || into.removed !== null) refuse("One of them is not on the list any more.");
    for (const table of ["shopOrders", "shopInvoices", "shopSubscriptions"] as const)
      for (const row of await all(ctx, table, shop._id))
        if (row.customer === from.no) await ctx.db.patch(table, row._id, { customer: into.no });
    await ctx.db.patch("shopCustomers", from._id, { removed: ctx.now(), into: into.no });
    return `Put ${from.name} (${from.no}) together with ${into.name} (${into.no}).`;
  },
});

export const changeCustomer = mutation({
  args: {
    ...visitor,
    customer: v.number(),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    town: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  returns: v.string(),
  handler: async (ctx, { visitor, customer: no, ...given }) => {
    const shop = await enter(ctx, visitor);
    await slow(ctx, shop);
    const before = await customer(ctx, shop._id, no);
    const news = Object.entries(given).map(([field, value]) => [field, value.trim()] as const);
    if (news.some(([, value]) => value.length > LONGEST)) refuse(`Keep it under ${LONGEST} letters.`);
    if (given.name !== undefined && !given.name.trim()) refuse("A customer needs a name.");
    const changed = news.filter(([field, value]) => value !== (before[field as keyof typeof given] ?? ""));
    if (!changed.length) return `Nothing to change for ${before.name}.`;
    const patch = changed.map(([field, value]) => [field, value || (field === "town" ? "" : null)]);
    await ctx.db.patch("shopCustomers", before._id, Object.fromEntries(patch));
    return `Changed the ${list(changed.map(([field]) => field))} of ${given.name?.trim() ?? before.name}.`;
  },
});

export const endSubscription = mutation({
  args: { ...visitor, customer: v.number() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const shop = await enter(ctx, args.visitor);
    await slow(ctx, shop);
    const { no, name } = await customer(ctx, shop._id, args.customer);
    const running = (await all(ctx, "shopSubscriptions", shop._id)).find(
      (one) => one.customer === no && one.ended === null,
    );
    if (!running) refuse(`${name} has no subscription.`);
    await ctx.db.patch("shopSubscriptions", running._id, { ended: ctx.now() });
    return `Ended "${running.what}" for ${name}.`;
  },
});

export const forgiveInvoice = mutation({
  args: { ...visitor, invoice: v.number() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const shop = await enter(ctx, args.visitor);
    await slow(ctx, shop);
    const invoice = (await all(ctx, "shopInvoices", shop._id)).find(({ no }) => no === args.invoice);
    if (invoice?.state !== "open") refuse(`There is no open invoice ${args.invoice}.`);
    await ctx.db.patch("shopInvoices", invoice._id, { state: "forgiven" });
    const { name } = await customer(ctx, shop._id, invoice.customer);
    return `${name} does not owe ${dollars(invoice.amount)} any more.`;
  },
});
