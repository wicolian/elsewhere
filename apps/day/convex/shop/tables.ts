// The tables of the made-up shop. The first seven are the shop, and every copy has its own. The last four are about
// copies and visits, so they only exist for real. People, orders and invoices go by the number on their paper.
import { defineTable } from "convex/server";
import { v } from "convex/values";

const words = <const Word extends string>(...all: Word[]) => v.union(...all.map((one) => v.literal(one)));
const shop = v.id("shops");
const maybeText = v.union(v.string(), v.null());
const maybeNumber = v.union(v.number(), v.null());

/** `held`: it waits in a copy. `dropped`: somebody took it back before it left. */
const leaving = words("held", "leaving", "gone", "dropped");
/** What an agent called, as it called it. */
export const called = v.object({ tool: v.string(), args: v.record(v.string(), v.any()), says: v.string() });

export const shopTables = {
  shops: defineTable({ visitor: v.string() }).index("by_visitor", ["visitor"]),
  shopCustomers: defineTable({
    shop,
    no: v.number(),
    name: v.string(),
    email: maybeText,
    town: v.string(),
    since: v.number(),
    note: maybeText,
    /** When they were taken off the list. */
    removed: maybeNumber,
    /** The customer they were put together with. */
    into: maybeNumber,
  }).index("by_shop", ["shop", "no"]),
  shopOrders: defineTable({
    shop,
    no: v.number(),
    customer: v.number(),
    what: v.string(),
    price: v.number(),
    at: v.number(),
    state: words("waiting", "arrived", "returned"),
    /** Dollars given back so far. */
    refunded: v.number(),
  }).index("by_shop", ["shop", "no"]),
  shopInvoices: defineTable({
    shop,
    no: v.number(),
    customer: v.number(),
    amount: v.number(),
    due: v.number(),
    state: words("open", "forgiven"),
  }).index("by_shop", ["shop", "no"]),
  shopSubscriptions: defineTable({
    shop,
    customer: v.number(),
    what: v.string(),
    monthly: v.number(),
    ended: maybeNumber,
  }).index("by_shop", ["shop", "customer"]),
  shopMails: defineTable({
    shop,
    customer: v.number(),
    text: v.string(),
    state: leaving,
    at: v.number(),
  }).index("by_shop", ["shop", "customer"]),
  shopRefunds: defineTable({
    shop,
    order: v.number(),
    customer: v.number(),
    amount: v.number(),
    state: leaving,
    at: v.number(),
  }).index("by_shop", ["shop", "customer"]),

  // ---- about the copies ----
  /** Somebody told the agents what to do. */
  shopRuns: defineTable({
    shop,
    says: v.string(),
    /** Whether a model is at work, or an earlier run of one is played again. */
    mode: words("live", "earlier"),
    state: words("open", "kept", "thrown"),
    at: v.number(),
  }).index("by_shop", ["shop"]),
  shopAgents: defineTable({
    shop,
    run: v.id("shopRuns"),
    index: v.number(),
    world: v.string(),
    state: words("working", "done", "failed"),
    calls: v.array(called),
    /** Its own last words about the job. */
    said: maybeText,
    spent: v.number(),
    /** The model could not be reached for this one, so what one did earlier is played. */
    isPlayed: v.optional(v.boolean()),
  })
    .index("by_shop", ["shop"])
    .index("by_run", ["run", "index"])
    .index("by_world", ["world"]),
  /** An agent from outside, that the visitor let in. The door keeps its address and what it does, see `guest.ts`. */
  shopGuests: defineTable({ shop, guest: v.string() }).index("by_shop", ["shop"]),
  /** When the visitor was last here, and the orders that came in while they looked. */
  shopVisits: defineTable({ shop, at: v.number(), next: v.number(), came: v.number() })
    .index("by_shop", ["shop"])
    .index("by_at", ["at"]),
};
