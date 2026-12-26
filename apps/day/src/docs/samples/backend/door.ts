import { v } from "convex/values";
import { createDoor } from "convex-elsewhere/mcp";
import { api, components } from "./_generated/api";
import { mutation, query, worlds } from "./elsewhere";

export const door = createDoor(components.elsewhere, {
  name: "The kitchen",
  worlds,
  tools: {
    couriers: {
      says: "The couriers of a zone, and how many orders each carries.",
      args: { zone: v.string() },
      query: api.shop.couriers,
    },
    set_load: {
      says: "Change how many orders a courier carries.",
      args: { courier: v.id("couriers"), load: v.number() },
      about: { courier: "The _id of a courier" },
      mutation: api.shop.setLoad,
    },
  },
});

// These four are for people. Check in each who is asking, as you do everywhere else in your app.

export const invite = mutation({
  args: {},
  handler: (ctx) => door.invite(ctx, { name: "A guest", ttl: 30 * 60 * 1000 }),
});

/** Live: who is in, what it did, and what it asks you. */
export const look = query({
  args: { id: v.string() },
  handler: (ctx, { id }) => door.look(ctx, id),
});

/** `seen` is the `moves` that `look` gave you, so nothing becomes real that you did not see. */
export const keep = mutation({
  args: { id: v.string(), seen: v.number() },
  handler: (ctx, { id, seen }) => door.keep(ctx, id, { seen }),
});

export const throwAway = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => door.throwAway(ctx, id),
});
