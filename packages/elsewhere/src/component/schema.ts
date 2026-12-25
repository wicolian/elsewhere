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
  /**
   * `due`: a job that runs when the world's clock reaches `at`. `held`: waits for the merge.
   * `done`: it ran or was cancelled here. Kept, because the merge must do the same to the parent's copy of the job.
   */
  state: v.union(v.literal("due"), v.literal("held"), v.literal("done")),
  /** A copy of a job that was already pending in the parent. */
  inherited: v.boolean(),
};

/** Every scope counts the worlds that leave from it. `epoch` goes up each time one does, `open` is how many are still open. */
const counts = { epoch: v.number(), open: v.number() };

/**
 * Where a world leaves the scope it was opened from, where that one left the next, and so on up to reality. A world
 * sees each of those scopes as it was when that epoch began. Each world keeps its own list, so refreshing one never
 * moves the ground under the worlds opened from it.
 *
 * `filedBy` is for the last one, reality: the fields its history is filed by since then, as "table.field".
 */
export const forks = v.array(
  v.object({ scope, epoch: v.number(), filedBy: v.optional(v.array(v.string())) }),
);

/** One place in a table: all rows with this value in this field. A row without the field has no value. */
export const place = { field: v.string(), value: v.optional(v.any()) };

export default defineSchema({
  /** One row: the counts of reality. Real mutations only read it, so they never conflict with each other over it. */
  reality: defineTable(counts),

  worlds: defineTable({
    name: v.string(),
    kind,
    state,
    parent: v.union(v.id("worlds"), v.null()),
    forks,
    openedAt: v.number(),
    /** When it left, or last caught up. After that it is left alone for `ttl` milliseconds and then discarded. */
    asOf: v.number(),
    ttl: v.number(),
    clock: v.number(),
    meta: v.any(),
    /** When it was merged or discarded. This row says what became of it for a week, and then goes too. */
    closedAt: v.optional(v.number()),
    ...counts,
  })
    .index("by_parent", ["parent"])
    .index("by_parent_state", ["parent", "state"])
    .index("by_state", ["state"])
    .index("by_closed", ["closedAt"]),

  /**
   * Copy on write. The first time a row changes in an epoch, what it was before is kept here.
   * `before: null` means there was no row. No `before` at all means this world had not touched the row.
   *
   * Everybody writes to reality, so its history is filed by place, once for each place the row was in or came to. A world
   * that reads one place then looks at nothing else, and what happens elsewhere in the table does not concern it.
   */
  history: defineTable({
    scope,
    table: v.string(),
    docId: v.string(),
    epoch: v.number(),
    before: v.optional(v.any()),
    field: v.optional(place.field),
    value: place.value,
  })
    .index("by_doc", ["scope", "docId", "epoch"])
    .index("by_table", ["scope", "table", "epoch"])
    .index("by_place", ["scope", "table", "field", "value", "epoch"])
    .index("by_epoch", ["scope", "epoch"]),

  /** What a world changed. `doc: null` means removed here, `base: null` means added here. */
  overlay: defineTable({
    world: v.id("worlds"),
    table: v.string(),
    docId: v.string(),
    doc: v.any(),
    base: v.any(),
  })
    .index("by_doc", ["world", "docId"])
    .index("by_table", ["world", "table"]),

  /** Effects and scheduled jobs made inside a world, waiting for the merge. */
  held: defineTable({ world: v.id("worlds"), ...held })
    .index("by_world", ["world"])
    .index("by_state", ["world", "state", "at"])
    .index("by_ticket", ["world", "ticket"]),
});
