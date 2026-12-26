import type { FunctionHandle } from "convex/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Doc, Id } from "./_generated/dataModel.js";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { halfFull } from "../limits.js";
import { asText } from "../mcp/arguments.js";
import { callIn, unaware } from "../signed.js";
import { state } from "./schema.js";

// Agents of other people, let in through `mcp/`. Each has an address, and behind the address there is one world at a time.

const DAY = 24 * 60 * 60_000;
/** So many calls are shown. */
const SHOWN = 50;
/** So much is kept of what a call said, and of what it was told. */
const CHARS = 500;

const maybe = v.union(v.string(), v.null());
const world = v.union(v.object({ id: v.id("worlds"), state }), v.null());

export const invite = mutation({
  args: { key: v.string(), name: v.string(), given: v.any(), meta: v.any(), expiresAt: v.number() },
  returns: v.id("guests"),
  handler: (ctx, given) =>
    ctx.db.insert("guests", { ...given, world: null, client: null, asked: null, moves: 0 }),
});

/** Who comes with this address. */
export const find = query({
  args: { key: v.string() },
  returns: v.union(
    v.object({ id: v.id("guests"), name: v.string(), meta: v.any(), expiresAt: v.number(), world }),
    v.null(),
  ),
  handler: async (ctx, { key }) => {
    const guest = await ctx.db
      .query("guests")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (!guest) return null;
    const { _id: id, name, meta, expiresAt } = guest;
    return { id, name, meta, expiresAt, world: await worldOf(ctx, guest) };
  },
});

async function worldOf(ctx: QueryCtx, guest: Doc<"guests">) {
  const world = guest.world && (await ctx.db.get("worlds", guest.world));
  return world ? { id: world._id, state: world.state } : null;
}

/** For the app: what this agent is doing. */
export const look = query({
  args: { id: v.string() },
  returns: v.union(
    v.object({
      name: v.string(),
      client: maybe,
      expiresAt: v.number(),
      world,
      asked: maybe,
      moves: v.number(),
      calls: v.array(
        v.object({ tool: v.string(), args: v.string(), says: v.string(), ok: v.boolean(), at: v.number() }),
      ),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("guests", args.id),
      guest = id && (await ctx.db.get("guests", id));
    if (!guest) return null;
    const { name, client, expiresAt, world, asked, moves } = guest;
    const calls = world
      ? await ctx.db
          .query("guestCalls")
          .withIndex("by_world", (q) => q.eq("world", world))
          .order("desc")
          .take(SHOWN)
      : [];
    return {
      ...{ name, client, expiresAt, asked, moves, world: await worldOf(ctx, guest) },
      calls: calls.reverse().map(({ tool, args, says, ok, at }) => ({ tool, args, says, ok, at })),
    };
  },
});

/** Ask the app whether there may be one more call. It says no by throwing, and then nothing here has happened. */
const askFirst = (ctx: MutationCtx, before: string | null, guest: Id<"guests">, tool: string) =>
  before === null ? null : ctx.runMutation(before as FunctionHandle<"mutation">, { guest, tool });

const before = v.union(v.string(), v.null());

const outcome = v.union(
  v.object({ ok: v.literal(true), answer: v.any() }),
  /** `says`: why not, for the agent. */
  v.object({ ok: v.literal(false), says: v.string() }),
  /** The world is closed, or the agent is in another one by now. */
  v.object({ ok: v.literal(false), isOver: v.literal(true) }),
);
const here = { id: v.id("guests"), world: v.id("worlds"), before };

/** Whether it may have a new world. Asked before one is opened, and also when a person has closed the last one. */
export const mayStartOver = mutation({
  args: { id: v.id("guests"), before, tool: v.string() },
  returns: outcome,
  handler: async (ctx, { id, before, tool }) => {
    try {
      await askFirst(ctx, before, id, tool);
      return { ok: true as const, answer: null };
    } catch (error) {
      return { ok: false as const, says: whyNot(error, tool, {}) };
    }
  },
});

/**
 * Put an agent into a world that was just opened for it. `from` is the world it was in as far as the caller knows. Two
 * calls can arrive at once, and only one of them gets its way: false means that the new world is not needed.
 */
export const settle = mutation({
  args: { id: v.id("guests"), from: v.union(v.id("worlds"), v.null()), to: v.id("worlds"), client: maybe },
  returns: v.boolean(),
  handler: async (ctx, { id, from, to, client }) => {
    const guest = await ctx.db.get("guests", id);
    if (!guest || guest.world !== from || guest.expiresAt <= Date.now()) return false;
    await ctx.db.patch("guests", id, { world: to, client: client ?? guest.client, asked: null, moves: 0 });
    return true;
  },
});

/**
 * One call of an agent. What the app does and the note about it are one transaction. If the app throws, everything it did
 * is undone and only the note stays. Without `run` there is nothing to do but to ask whether it may, and to note it.
 */
export const call = mutation({
  args: {
    ...{ ...here, tool: v.string(), args: v.any(), run: maybe, reads: v.boolean() },
    /** Which of the arguments that the agent never hears of this function takes. All of them, if this is missing. */
    given: v.optional(v.array(v.string())),
  },
  returns: outcome,
  handler: async (ctx, { id, world, before, tool, args, run, reads, given }) => {
    const guest = await inside(ctx, id, world);
    if (!guest) return { ok: false as const, isOver: true as const };
    const added = Object.entries(guest.given as object).filter(([name]) => !given || given.includes(name));
    const payload = { ...args, ...Object.fromEntries(added) };
    let done: { ok: true; answer: unknown } | { ok: false; says: string };
    try {
      await askFirst(ctx, before, id, tool);
      const answer: unknown =
        run && (await ctx.runMutation(internal.guests.act, { world, tool, run, payload, reads }));
      done = { ok: true, answer };
    } catch (error) {
      done = { ok: false, says: whyNot(error, tool, args) };
    }
    const says = done.ok ? done.answer : done.says;
    await note(ctx, { guest: id, world, tool, ok: done.ok, args: short(args), says: short(says) });
    // What it asked a person about is not all there is any more.
    if (done.ok && !reads) await ctx.db.patch("guests", id, { moves: guest.moves + 1, asked: null });
    return done;
  },
});

/** The agent asks a person to make its world real. That is all it can do about it. */
export const ask = mutation({
  args: { ...here, tool: v.string(), says: v.string() },
  returns: outcome,
  handler: async (ctx, { id, world, before, tool, says }) => {
    if (!(await inside(ctx, id, world))) return { ok: false as const, isOver: true as const };
    try {
      await askFirst(ctx, before, id, tool);
    } catch (error) {
      return { ok: false as const, says: whyNot(error, tool, {}) };
    }
    await ctx.db.patch("guests", id, { asked: says });
    await note(ctx, { guest: id, world, tool, ok: true, args: "{}", says: short(says) });
    return { ok: true as const, answer: null };
  },
});

/** The agent, while its address works and it is in this world. A person may have decided since the caller looked. */
async function inside(ctx: QueryCtx, id: Id<"guests">, world: Id<"worlds">) {
  const guest = await ctx.db.get("guests", id);
  const isHere = guest?.world === world && guest.expiresAt > Date.now();
  return isHere && (await worldOf(ctx, guest))?.state === "open" ? guest : null;
}

/** In a transaction of its own: if the function turns out to know nothing of worlds, what it did for real is undone. */
export const act = internalMutation({
  args: { world: v.id("worlds"), tool: v.string(), run: v.string(), payload: v.any(), reads: v.boolean() },
  returns: v.any(),
  handler: (ctx, { world, tool, run, payload, reads }) =>
    callIn(
      { calledFrom: world },
      payload,
      (args) =>
        reads
          ? ctx.runQuery(run as FunctionHandle<"query">, args)
          : ctx.runMutation(run as FunctionHandle<"mutation">, args),
      () => unaware(`The function behind ${tool}`),
    ),
});

/** The address opens nothing from now on. Its world stays as it is. */
export const close = mutation({
  args: { id: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("guests", args.id),
      guest = id && (await ctx.db.get("guests", id));
    // A minute ago and not now: the door looks at another clock, and closed means closed there too.
    const expiresAt = Date.now() - 60_000;
    if (guest && guest.expiresAt > expiresAt) await ctx.db.patch("guests", id, { expiresAt });
    return null;
  },
});

/** Runs once a day. An address that ran out is still told so for a day, and then it is one that never was. */
export const forget = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const old = ctx.db.query("guests").withIndex("by_expiry", (q) => q.lt("expiresAt", Date.now() - DAY));
    for await (const { _id } of old) {
      const calls = ctx.db.query("guestCalls").withIndex("by_guest", (q) => q.eq("guest", _id));
      for await (const call of calls) {
        await ctx.db.delete("guestCalls", call._id);
        if (await halfFull(ctx)) return await again(ctx);
      }
      await ctx.db.delete("guests", _id);
      if (await halfFull(ctx)) return await again(ctx);
    }
    return null;
  },
});
const again = async (ctx: MutationCtx) => {
  await ctx.scheduler.runAfter(0, internal.guests.forget, {});
  return null;
};

const note = (ctx: MutationCtx, call: Omit<Doc<"guestCalls">, "_id" | "_creationTime" | "at">) =>
  ctx.db.insert("guestCalls", { ...call, at: Date.now() });

const short = (value: unknown) => {
  const text = asText(value);
  return text.length > CHARS ? `${text.slice(0, CHARS)}…` : text;
};

/**
 * What an agent may hear of an error. A ConvexError was written for whoever called. Anything else is a fault, and its
 * words can have in them what the agent must not know, like the arguments we added. Only the log gets those.
 */
function whyNot(error: unknown, tool: string, args: object): string {
  if (error instanceof ConvexError) {
    const { message } = Object(error.data) as { message?: unknown };
    return typeof message === "string" ? message : asText(error.data);
  }
  console.error(`The tool ${tool} failed for an agent.`, error);
  // An id of another table passes for a string until Convex looks at it.
  const [, name] = /\n?Path: \.(\w+)/.exec(String(error)) ?? [];
  if (name && Object.hasOwn(args, name))
    return `\`${name}\` is not something this tool can use. Nothing was changed.`;
  return "That did not work, because of a fault in the app. Nothing was changed.";
}
