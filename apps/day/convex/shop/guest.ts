// Bring your own agent. A visitor gets an address for theirs, and behind it is a copy of their own made-up shop. What the
// agent does there becomes real when the visitor presses the button, and there is no other way.
import { createDoor, type Tool } from "convex-elsewhere/mcp";
import { v } from "convex/values";
import type { PropertyValidators } from "convex/values";
import { refuse } from "../access";
import { api, components, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { internalMutation, internalQuery, mutation, query, worlds } from "../elsewhere";
import { atMost, atMostForAll, GUEST_CHARS, GUEST_LIFE_MS } from "../limits";
import { tellAll } from "./brief";
import { listOf } from "./counter";
import { CLOSED, enter, shopOf, visitor } from "./door";
import type { Writing } from "./door";
import { lookAt } from "./look";
import { about, closeRun, nowReal, openRun } from "./runs";
import { TOOLS } from "./tools";

const text = v.optional(v.string());
/** What an agent may say to each of the shop's functions. The visitor is not among it: that is ours to say. */
const TAKES: Record<keyof typeof TOOLS, PropertyValidators> = {
  removeCustomers: { customers: v.array(v.number()) },
  mergeCustomers: { from: v.number(), into: v.number() },
  changeCustomer: { customer: v.number(), name: text, email: text, town: text, note: text },
  endSubscription: { customer: v.number() },
  forgiveInvoice: { invoice: v.number() },
  refund: { order: v.number(), amount: v.number() },
  mail: { customers: v.array(v.number()), text: v.string() },
};
const ABOUT = {
  customer: "The number of a customer",
  customers: "The numbers of the customers",
  amount: "In dollars",
};

// #region door
export const door = createDoor(components.elsewhere, {
  name: "The Third Drawer",
  worlds,
  about: "A small shop for the things that end up in the third kitchen drawer. Begin with `customers`.",
  tools: {
    customers: {
      says: "The whole customer list, with orders, invoices, subscriptions and notes.",
      query: internal.shop.guest.customers,
    },
    ...Object.fromEntries(
      Object.entries(TOOLS).map(([name, { says, run }]): [string, Tool] => [
        name,
        { says, args: TAKES[name]!, about: ABOUT, mutation: run },
      ]),
    ),
  },
  whatChanged: internal.shop.guest.changed,
  before: internal.shop.guest.pace,
  chars: GUEST_CHARS,
});
// #endregion

export const customers = internalQuery({
  args: visitor,
  returns: v.string(),
  handler: async (ctx, args) =>
    tellAll(await listOf(ctx, (await enter(ctx, args.visitor))._id), ctx.now()) || "Nobody is on the list.",
});

/** The agent hears what our checks found, the same as the person sees. */
export const changed = internalQuery({
  args: visitor,
  returns: v.string(),
  handler: async (ctx, args) => {
    const { deeds, finds } = await lookAt(ctx, await enter(ctx, args.visitor));
    if (!finds.length) return "Nothing yet.";
    return `${finds.map(({ says }) => says).join("\n")}\n\nBy the numbers of the customers: ${JSON.stringify(deeds)}`;
  },
});

/** Before every call. This runs for real, because a copy cannot count. */
export const pace = internalMutation({
  args: { guest: v.string(), tool: v.string() },
  returns: v.null(),
  handler: async (ctx, { guest, tool }) => {
    await atMost(ctx, "callPerGuest", guest, "That is a lot of calls at once.");
    await atMost(ctx, "callPerGuestInAll", guest, "That is all the calls for now.");
    if (tool === "start_over") await atMost(ctx, "copyPerGuest", guest, "That is a lot of new copies.");
    return null;
  },
});

const guestOf = (ctx: Pick<QueryCtx, "db">, shop: Id<"shops">) =>
  ctx.db
    .query("shopGuests")
    .withIndex("by_shop", (q) => q.eq("shop", shop))
    .unique();

/** An address for the agent of this visitor. It is shown once, and the one before it stops working. */
export const invite = mutation({
  args: visitor,
  returns: v.object({ guest: v.string(), path: v.string() }),
  handler: async (ctx, { visitor }) => {
    const shop = await enterForReal(ctx, visitor);
    await atMostForAll(ctx, "guest", visitor, {
      visitor: "That is a lot of new addresses.",
      all: "That is all the addresses we can give out today.",
    });
    const run = await openRun(ctx, shop._id);
    if (run) await closeRun(ctx, run, null);
    await sendOff(ctx, shop._id);
    const { id: guest, path } = await door.invite(ctx, {
      ...{ name: "Your own agent", given: { visitor }, meta: { shop: shop._id }, ttl: GUEST_LIFE_MS },
    });
    await ctx.db.insert("shopGuests", { shop: shop._id, guest });
    return { guest, path };
  },
});

/** What the agent is doing. Null when nobody was let in, or when what it did is real by now. */
export const now = query({
  args: visitor,
  handler: async (ctx, { visitor }) => {
    const shop = await shopOf(ctx, visitor);
    const row = shop && (await guestOf(ctx, shop._id)),
      guest = row && (await door.look(ctx, row.guest));
    if (!guest || guest.world?.state === "merged") return null;
    const { client, expiresAt, world, asked, moves, calls } = guest;
    const isOpen = world?.state === "open";
    return {
      ...{ guest: row.guest, client, expiresAt, asked, moves },
      world: isOpen ? world.id : null,
      /** It had a copy, and it can start over in a new one. */
      wasThrown: world !== null && !isOpen,
      calls: calls.map(({ tool, says, ok, at }) => ({ tool, says, ok, at })),
    };
  },
});

/** Make it real. `seen` is how much the agent had done when the visitor looked. */
export const keep = mutation({
  args: {
    ...{ ...visitor, seen: v.number() },
    settle: v.optional(v.union(v.literal("reality"), v.literal("world"))),
  },
  handler: async (ctx, { visitor, seen, settle }) => {
    const shop = await enterForReal(ctx, visitor);
    const guest = (await guestOf(ctx, shop._id))?.guest,
      world = guest ? (await door.look(ctx, guest))?.world : null;
    if (!guest || world?.state !== "open") refuse("This copy is not there any more.");
    const { asOf } = (await worlds.get(ctx, world.id))!;
    const kept = await door.keep(ctx, guest, { seen, settle: () => settle });
    if (kept.ok) return await nowReal(ctx, shop, asOf, kept);
    if ("moved" in kept) refuse("Your agent did something else just now. Look again.");
    return { ok: false as const, clashes: kept.clashes.length, about: about(kept.clashes) };
  },
});

/** It never happened. The address still works, so the agent can start over. */
export const throwAway = mutation({
  args: visitor,
  returns: v.null(),
  handler: async (ctx, { visitor }) => {
    const row = await guestOf(ctx, (await enterForReal(ctx, visitor))._id);
    if (row) await door.throwAway(ctx, row.guest);
    return null;
  },
});

/** Never mind. The address stops working. */
export const cancel = mutation({
  args: visitor,
  returns: v.null(),
  handler: async (ctx, { visitor }) => {
    await sendOff(ctx, (await enterForReal(ctx, visitor))._id);
    return null;
  },
});

/** The agent goes, its copy goes, and its address stops working. */
export async function sendOff(ctx: MutationCtx | Writing, shop: Id<"shops">) {
  const row = await guestOf(ctx, shop);
  if (!row) return;
  await door.throwAway(ctx, row.guest);
  await door.close(ctx, row.guest);
  await ctx.db.delete("shopGuests", row._id);
}

/** Who is let in and what becomes real is never decided inside a copy. */
async function enterForReal(ctx: Writing, visitor: string) {
  if (ctx.world) refuse(CLOSED);
  return await enter(ctx, visitor);
}
