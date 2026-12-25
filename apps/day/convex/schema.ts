// Two groups of tables. A day is made of `days`, `people`, `things`, `blocks` and `letters`, and every plan has its own
// copy of those. The desk is about plans, so it only exists for real.
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { FIRM, PLACE_KINDS } from "day-rules";

const words = <const Word extends string | number>(...all: Word[]) => v.union(...all.map((one) => v.literal(one)));
const day = v.id("days");
const maybe = v.union(v.string(), v.null());

export const role = words("you", "adult", "child", "desk");
export const place = words(...PLACE_KINDS);
export const letterState = words("held", "unneeded", "sending", "sent", "replaced", "yes", "no");

/** What a plan comes to, worked out in its copy after every change. */
export const outcome = v.object({
  problems: v.array(v.string()),
  changes: v.array(v.object({ says: v.string(), thing: v.string(), kind: v.string() })),
  letters: v.array(v.object({ to: v.string(), asks: v.boolean(), text: v.string() })),
  measure: v.object({
    problems: v.number(), kept: v.number(), moved: v.number(), handed: v.number(), dropped: v.number(), later: v.number(),
    asks: v.array(v.string()), tells: v.array(v.string()), slack: v.number(), free: v.number(), endsAt: v.number(),
    keptBig: v.boolean(), juggled: v.number(), trips: v.number(), helped: v.number(), lost: v.object({ work: v.number(), home: v.number() }),
  }),
  /** Two plans with the same shape are the same day. */
  shape: v.string(),
});
const thing = v.object({
  key: v.string(), title: v.string(), place, where: v.string(), start: v.number(), end: v.number(), doer: maybe, with: v.array(v.string()),
  weight: words(1, 2, 3), firm: v.array(words(...FIRM)), light: v.boolean(), state: words("on", "off", "later"), stuck: maybe,
});
/** What a reader makes of somebody's words, a model or the rules. Nothing in it is believed before `reading.ts` has looked. */
export const found = v.object({
  people: v.array(v.object({ key: v.string(), name: v.string(), role, side: words("home", "work"), ink: v.number() })),
  things: v.array(thing),
  shock: v.union(v.null(), v.object({
    says: v.string(), add: v.array(thing),
    blocks: v.array(v.object({ key: v.string(), who: v.string(), from: v.number(), until: v.number(), where: maybe, why: v.string() })),
    move: v.array(v.object({ thing: v.string(), start: v.number(), end: v.number() })),
    stuck: v.array(v.object({ thing: v.string(), why: v.string() })),
    travel: v.union(v.number(), v.null()),
  })),
  unsure: v.array(v.string()),
});
export const pulled = v.object({ name: v.string(), args: v.record(v.string(), v.any()) });

export default defineSchema({
  days: defineTable({
    /** Who it belongs to: a browser, or an account. Only `access.ts` reads these three. */
    visitor: maybe, account: maybe, share: maybe,
    sample: maybe,
    midnight: v.number(), travel: v.number(),
    /** The last thing that went wrong, in a sentence, and which of a sample's troubles have happened. */
    wrong: maybe, shocks: v.array(v.string()),
  }).index("by_visitor", ["visitor"]).index("by_account", ["account"]),
  people: defineTable({ day, key: v.string(), name: v.string(), role, side: words("home", "work"), ink: v.number() }).index("by_day", ["day"]),
  things: defineTable({
    day, key: v.string(), title: v.string(), place, where: v.string(), start: v.number(), end: v.number(),
    doer: maybe, with: v.array(v.string()), weight: words(1, 2, 3),
    firm: v.array(words(...FIRM)), light: v.boolean(), state: words("on", "off", "later"), stuck: maybe,
  }).index("by_day", ["day"]),
  blocks: defineTable({
    day, key: v.string(), who: v.string(), from: v.number(), until: v.number(), where: maybe, why: v.string(),
  }).index("by_day", ["day"]),
  letters: defineTable({
    day, to: v.string(), asks: v.boolean(), about: v.array(v.string()), text: v.string(),
    /** The words the rules wrote. While these stay the same, words of your own are left alone. */
    drafted: v.string(),
    state: letterState, note: maybe, at: v.number(),
    /** What a no to each thing in it means, in a sentence. */
    ifNo: v.optional(v.array(v.object({ thing: v.string(), says: v.string() }))),
  }).index("by_day", ["day", "to"]),

  // ---- the desk ----
  /** The people an account keeps between days. No model ever sees more of them than the name. */
  contacts: defineTable({ account: v.string(), name: v.string(), role, phone: maybe, email: maybe, saidNo: v.array(v.string()) })
    .index("by_account", ["account"]),
  visits: defineTable({ day, at: v.number() }).index("by_day", ["day"]).index("by_at", ["at"]),
  asks: defineTable({
    day, state: words("working", "ready", "kept", "stopped"), kept: maybe, startedAt: v.number(), readyAt: v.union(v.number(), v.null()),
  }).index("by_day", ["day"]),
  agents: defineTable({
    day, ask: v.id("asks"), index: v.number(), world: v.string(),
    /** Changes whenever somebody else takes over this agent's job. A late answer with an old lease counts for nothing. */
    lease: v.string(),
    /** Who does the job: a model, the rules, or a model's run from earlier. */
    mode: words("ai", "rules", "replay"), state: words("working", "done", "failed"), fixedByRules: v.boolean(),
    doing: v.string(), todo: v.union(v.array(pulled), v.null()),
    /** How often it planned, and how often it was asked for a different day. */
    plans: v.number(), again: v.number(),
    outcome: v.union(outcome, v.null()), rank: v.union(v.number(), v.null()),
  }).index("by_day", ["day"]).index("by_ask", ["ask", "index"]).index("by_world", ["world"]),
  /** Words on their way to becoming a day. They are deleted the moment they have been read. */
  readings: defineTable({
    day, what: words("day", "trouble"), text: maybe,
    /** What could not be made out, in sentences for the person who wrote it. */
    unsure: v.array(v.string()),
  }).index("by_day", ["day"]),
  replies: defineTable({ day, letter: v.id("letters"), token: v.string() })
    .index("by_day", ["day"]).index("by_token", ["token"]).index("by_letter", ["letter"]),
});
