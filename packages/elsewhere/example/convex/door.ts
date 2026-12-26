import { ConvexError, v } from "convex/values";
import { createDoor } from "convex-elsewhere/mcp";
import { api, components, internal } from "./_generated/api";
import { internalMutation, mutation, query, worlds } from "./elsewhere";

export const door = createDoor(components.elsewhere, {
  name: "The kitchen",
  worlds,
  tools: {
    couriers: {
      says: "The couriers of a zone.",
      args: { zone: v.number() },
      given: [],
      query: api.shop.zone,
    },
    set_load: {
      says: "Say how many orders a courier carries.",
      args: { courier: v.id("couriers"), load: v.number() },
      about: { load: "How many orders" },
      given: [],
      mutation: api.shop.setLoad,
    },
    cancel: { says: "Cancel an order.", args: { order: v.id("orders") }, mutation: api.shop.cancel },
    sign: { says: "Sign a menu.", args: { word: v.string() }, mutation: internal.door.sign },
    forget: { says: "Is made with Convex's own builder.", given: [], mutation: internal.lab.forgotten },
  },
  before: internal.door.before,
});

export const invite = mutation({
  args: { customer: v.string(), ttl: v.optional(v.number()) },
  handler: (ctx, { customer, ttl }) => door.invite(ctx, { name: "An agent", given: { customer }, ttl }),
});
export const look = query({ args: { id: v.string() }, handler: (ctx, { id }) => door.look(ctx, id) });
export const keep = mutation({
  args: { id: v.string(), seen: v.number() },
  handler: (ctx, { id, seen }) => door.keep(ctx, id, { seen }),
});
export const throwAway = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => door.throwAway(ctx, id),
});

/** Writes first and looks afterwards, so that a test sees whether what it wrote is undone. */
export const sign = internalMutation({
  args: { word: v.string(), customer: v.string() },
  handler: async (ctx, { word, customer }) => {
    await ctx.db.insert("couriers", { name: `${customer}: ${word}`, zone: 9, load: 0 });
    if (word === "too much") throw new ConvexError("That is a word we do not sign.");
    if (word === "broken") throw new Error(`Nobody may read that ${customer} is behind this`);
  },
});

/** Twenty calls for each, and that is enough for a test. */
export const before = internalMutation({
  args: { guest: v.string(), tool: v.string() },
  handler: async (ctx, { guest }) => {
    const calls = await ctx.runQuery(components.elsewhere.guests.look, { id: guest });
    if (calls && calls.calls.length >= 20)
      throw new ConvexError("That is a lot of calls. Try again in a minute.");
  },
});
