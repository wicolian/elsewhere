import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** Where a row lives: the app's real tables, or one world. */
export const scope = v.union(v.literal("reality"), v.id("worlds"));

export const kind = v.union(v.literal("decision"), v.literal("dream"));
export const state = v.union(v.literal("open"), v.literal("merged"), v.literal("discarded"));

export const held = {
  kind: v.string(),
  label: v.string(),
  payload: v.any(),
  /** A function handle. `null` asks to cancel the job in `ticket`, which was scheduled before this world opened. */
  run: v.union(v.string(), v.null()),
  at: v.number(),
  /** The job id the app was given. Effects have none. */
  ticket: v.union(v.string(), v.null()),
  /** A job runs when the world's clock reaches `at`. Anything else waits for the merge. */
  due: v.boolean(),
  /** Already pending in the parent when this world opened. */
  inherited: v.boolean(),
};

/** Every scope counts the worlds opened from it. `epoch` goes up at each opening, `open` is how many are still open. */
const forks = { epoch: v.number(), open: v.number() };

export default defineSchema({
  /** One row: the forks of reality. Real mutations only read it, so they never conflict with each other over it. */
  reality: defineTable(forks),

  worlds: defineTable({
    name: v.string(),
    kind,
    state,
    parent: v.union(v.id("worlds"), v.null()),
    /** The parent's epoch when this world opened. The world sees the parent as it was at the start of that epoch. */
    forkSeq: v.number(),
    openedAt: v.number(),
    clock: v.number(),
    meta: v.any(),
    ...forks,
  })
    .index("by_parent", ["parent", "state", "forkSeq"])
    .index("by_state", ["state"]),

  /**
   * Copy on write. The first time a row changes in an epoch, what it was before is kept here.
   * `before: null` means there was no row. No `before` at all means this world had not touched the row.
   */
  history: defineTable({
    scope,
    table: v.string(),
    docId: v.string(),
    seq: v.number(),
    before: v.optional(v.any()),
  })
    .index("by_doc", ["scope", "docId", "seq"])
    .index("by_table", ["scope", "table", "seq"])
    .index("by_seq", ["scope", "seq"]),

  /** What a world changed. `doc: null` means removed here, `base: null` means added here. */
  overlay: defineTable({ world: v.id("worlds"), table: v.string(), docId: v.string(), doc: v.any(), base: v.any() })
    .index("by_doc", ["world", "docId"])
    .index("by_table", ["world", "table"]),

  /** Effects and scheduled jobs made inside a world, waiting for the merge. */
  held: defineTable({ world: v.id("worlds"), ...held })
    .index("by_world", ["world"])
    .index("by_due", ["world", "due", "at"])
    .index("by_ticket", ["world", "ticket"]),
});
