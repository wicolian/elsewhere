import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import type { Infer } from "convex/values";

// Two kinds of table live here.
// The city: what a world is a copy of. Only wrapped functions (./elsewhere) touch these.
// The desk: asks, agents and recordings. They are about worlds, so they never live inside one.

const city = v.id("cities");
const nullable = <T extends ReturnType<typeof v.number>>(x: T) => v.union(x, v.null());

export const isleId = v.union(v.literal("saltgate"), v.literal("kilnhill"), v.literal("lantern"),
  v.literal("reedside"), v.literal("moonpier"), v.literal("slipway"));
export const linkId = v.union(v.literal("a"), v.literal("b"), v.literal("c"), v.literal("d"), v.literal("e"),
  v.literal("f"), v.literal("g"), v.literal("north"), v.literal("south"));

export const stats = v.object({
  minute: v.number(), done: v.number(), onTime: v.number(), late: v.number(), lost: v.number(),
  waiting: v.number(), cash: v.number(), angry: v.number(), load: v.number(),
});
const leg = v.object({
  why: v.union(v.literal("pickup"), v.literal("deliver"), v.literal("move")),
  stops: v.array(v.object({ cell: v.number(), at: v.number() })),
});
const lever = v.object({ name: v.string(), args: v.record(v.string(), v.union(v.string(), v.number())) });
/** A lever that was pulled, and how it reads. */
export const pulled = v.object({ ...lever.fields, says: v.string() });
export const mix = v.array(lever);

/** What a question asks for, as far as simple rules can tell. See wish.ts. */
export const wish = v.object({
  banned: v.array(v.string()), focus: v.union(isleId, v.null()),
  care: v.object({ time: v.number(), cash: v.number(), people: v.number() }),
  budget: nullable(v.number()), storm: v.boolean(),
});
export type Wish = Infer<typeof wish>;

export default defineSchema({
  // The city. Every row starts with `city`, and every read goes through an index that starts with it.
  cities: defineTable({
    visitor: v.string(), seed: v.number(), stormAt: v.number(),
    minute: v.number(), realAt: v.number(), awake: v.boolean(), cash: v.number(),
    storm: v.union(v.null(), v.object({ from: v.number(), until: v.number(), broke: linkId })),
    // Finished orders leave the table after a few minutes. This is what they added up to.
    tally: v.object({
      onTime: v.number(), late: v.number(), lost: v.number(), angry: v.number(), busy: v.number(), shift: v.number(),
    }),
  }).index("by_visitor", ["visitor"]).index("by_awake", ["awake", "realAt"]),

  // One row per isle, so two people changing two isles never clash.
  isles: defineTable({
    city, isle: isleId, fee: v.number(), promise: v.number(), pausedUntil: v.number(), patience: v.number(),
  }).index("by_city", ["city"]),

  dispatch: defineTable({
    city, batch: v.union(v.literal(1), v.literal(2), v.literal(3), v.literal(4)),
    pick: v.union(v.literal("oldest"), v.literal("nearest"), v.literal("hot")),
  }).index("by_city", ["city"]),

  riders: defineTable({
    city, key: v.string(), name: v.string(), cell: v.number(), base: isleId, hired: v.boolean(), shiftEnds: v.number(),
    leg: v.union(leg, v.null()), carrying: v.array(v.string()),
  }).index("by_city", ["city"]),

  // `doneAt` is null while an order is live, so one index answers both "what is live" and "what just finished".
  orders: defineTable({
    city, key: v.string(), stall: v.string(), home: v.string(), dish: v.string(), price: v.number(), tip: v.number(),
    placedAt: v.number(), promisedAt: v.number(), readyAt: v.number(),
    state: v.union(v.literal("cooking"), v.literal("ready"), v.literal("onway"), v.literal("done"), v.literal("lost")),
    rider: v.union(v.string(), v.null()), doneAt: nullable(v.number()), customer: v.string(), visitor: v.boolean(),
  }).index("by_city_done", ["city", "doneAt"]),

  stalls: defineTable({
    city, key: v.string(), plot: v.string(), name: v.string(), dish: v.string(), price: v.number(), cookMin: v.number(),
    open: v.boolean(), popup: v.boolean(),
  }).index("by_city", ["city"]),

  links: defineTable({ city, key: linkId, open: v.boolean(), hiredUntil: nullable(v.number()) }).index("by_city", ["city"]),

  notes: defineTable({ city, at: v.number(), text: v.string() }).index("by_city", ["city", "at"]),
  messages: defineTable({ city, at: v.number(), to: v.string(), home: v.string(), text: v.string() }).index("by_city", ["city", "at"]),
  curve: defineTable({ city, stats }).index("by_city", ["city", "stats.minute"]),

  // The desk.
  presence: defineTable({ city, until: v.number() }).index("by_city", ["city"]),

  asks: defineTable({
    city, question: v.string(), wish, note: v.union(v.string(), v.null()),
    state: v.union(v.literal("thinking"), v.literal("ready"), v.literal("kept"), v.literal("stopped")),
    mode: v.union(v.literal("ai"), v.literal("scripted")),
    /** Who orders what in this ask's dreams. Every agent gets the same guess, and it is never the city's own seed. */
    seed: v.number(), stormAt: nullable(v.number()),
    /** The evening in which nobody does anything: how it ends, and how it gets there. */
    baseline: v.union(stats, v.null()), nothing: v.array(stats), rowsInCity: v.number(),
    kept: v.union(v.null(), v.object({ world: v.string(), at: v.number(), predicted: v.array(stats) })),
  }).index("by_city", ["city"]),

  agents: defineTable({
    city, ask: v.id("asks"), index: v.number(),
    /** Its decision world. */
    world: v.string(),
    state: v.union(v.literal("looking"), v.literal("acting"), v.literal("dreaming"), v.literal("done"), v.literal("failed")),
    doing: v.string(), dreams: v.number(), trace: v.union(v.id("traces"), v.null()),
    /** The levers pulled in its world, and the ones it is trying out right now, perhaps only in a dream. */
    inWorld: v.array(pulled), trying: v.array(pulled),
    /** The best evening it has lived. `score` is how this agent feels about it, `rank` is how the ask ranks it. */
    best: v.union(v.null(), v.object({ mix: v.array(pulled), trace: v.id("traces"), stats, score: v.number(), rank: v.number() })),
  }).index("by_ask", ["ask", "index"]).index("by_world", ["world"]).index("by_city", ["city"]),

  // One lived evening, packed small. See trace.ts.
  traces: defineTable({
    city, agent: nullable(v.number()), dream: v.number(),
    from: v.number(), until: v.number(), legs: v.bytes(), marks: v.bytes(), curve: v.array(stats), stats,
    links: v.array(v.object({ key: linkId, open: v.boolean(), hiredUntil: nullable(v.number()) })),
  }).index("by_city", ["city"]),
});
