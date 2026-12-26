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
  /**
   * A function handle. `null` is about something that was there before this world opened, and asks the merge to end it:
   * to delete the file in `ticket` if the kind is "file", and to cancel the job in it otherwise.
   */
  run: v.union(v.string(), v.null()),
  /** A job has the name of its function, as Convex writes it. */
  name: v.optional(v.string()),
  at: v.number(),
  /** The job id the app was given, or a file to delete. Effects have none. */
  ticket: v.union(v.string(), v.null()),
  /**
   * `due`: a job that runs when the world's clock reaches `at`. `held`: waits for the merge.
   * `done`: it ran or was cancelled here. Kept, because the merge must do the same to the parent's copy of the job.
   */
  state: v.union(v.literal("due"), v.literal("held"), v.literal("done")),
  /** How a job that is done went, in the words of Convex's own table of jobs. */
  ended: v.optional(
    v.union(
      v.object({ kind: v.literal("success") }),
      v.object({ kind: v.literal("canceled") }),
      v.object({ kind: v.literal("failed"), error: v.string() }),
    ),
  ),
  /** For a call to another component: what it answered here. The app may have counted on that. */
  answer: v.optional(v.any()),
  /** A copy of a job that was already pending in the parent. */
  inherited: v.boolean(),
};

/**
 * What a scope knows about the worlds opened from it. `watched`: at least one is open, so writes must keep what was
 * there. `epoch`: which stretch of history they keep it in. A new one begins when a world leaves after something was kept.
 */
const looking = { epoch: v.number(), watched: v.boolean() };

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

/** A row of the app, null, a list, or where its pieces are. */
const kept = v.any();

/** One place in a table: all rows with this value in this field. A row without the field has no value. */
export const place = { field: v.string(), value: v.optional(v.any()) };

export default defineSchema({
  /**
   * One row. Real mutations only read it, so they never conflict with each other over it, and opening a world leaves it
   * alone when it can.
   */
  reality: defineTable(looking),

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
    /**
     * Set if it is noted what its functions look at. A query cannot do that, so it tells the function that called it, and
     * nobody else: anyone can call a query, but only who runs in the world knows this key.
     */
    readsKey: v.optional(v.string()),
    /** When it was merged or discarded. This row says what became of it for a week, and then goes too. */
    closedAt: v.optional(v.number()),
    /**
     * The epoch of reality in its `forks`, once more, for the index that knows how far back anybody still looks. A world
     * that an older version of this component opened has none until it is refreshed.
     */
    since: v.optional(v.number()),
    ...looking,
  })
    .index("by_parent", ["parent"])
    .index("by_parent_state", ["parent", "state"])
    .index("by_state", ["state"])
    .index("by_since", ["state", "since"])
    .index("by_closed", ["closedAt"]),

  /**
   * Copy on write. The first time a row changes in an epoch, what it was before is kept here.
   * `before: null` means there was no row. No `before` at all means this world had not touched the row.
   */
  history: defineTable({
    scope,
    table: v.string(),
    docId: v.string(),
    epoch: v.number(),
    before: v.optional(kept),
  })
    .index("by_doc", ["scope", "docId", "epoch"])
    .index("by_table", ["scope", "table", "epoch"])
    .index("by_epoch", ["scope", "epoch"]),

  /**
   * Where to look in that history, a small row for each place the changed row was in or came to. Everybody writes to
   * reality, and a world that reads one place looks at nothing else: what happens elsewhere in the table does not
   * concern it. Without a field it can be anywhere, and every world that reads the table has to look.
   */
  filed: defineTable({
    scope,
    table: v.string(),
    docId: v.string(),
    epoch: v.number(),
    field: v.optional(place.field),
    value: place.value,
  })
    .index("by_doc", ["scope", "docId", "epoch"])
    .index("by_place", ["scope", "table", "field", "value", "epoch"]),

  /**
   * What a world changed. `doc: null` means removed here, `base: null` means added here. `read`: the app looked at the
   * row before it changed it, so a number in it may have been counted on from the old one.
   */
  overlay: defineTable({
    world: v.id("worlds"),
    table: v.string(),
    docId: v.string(),
    doc: kept,
    base: kept,
    read: v.boolean(),
  })
    .index("by_doc", ["world", "docId"])
    .index("by_table", ["world", "table"]),

  /** What each function of a world looked at, or a refresh made outdated, for a world that checks this when it merges. */
  reads: defineTable({ world: v.id("worlds"), reads: kept }).index("by_world", ["world"]),

  /** Parts of rows that are too big to lie next to anything. See `big.ts`. */
  pieces: defineTable({ bytes: v.bytes() }),

  /** Effects and scheduled jobs made inside a world, waiting for the merge. */
  held: defineTable({ world: v.id("worlds"), ...held })
    .index("by_world", ["world"])
    .index("by_state", ["world", "state", "at"])
    .index("by_ticket", ["world", "ticket"]),

  /**
   * Files that were stored in a world. They are real from the start, so when nobody keeps the world, somebody has to
   * throw them away. No world means just that. Only the app can, so they wait here until it opens or closes a world.
   */
  files: defineTable({ world: v.union(v.id("worlds"), v.null()), file: v.string() }).index("by_world", [
    "world",
    "file",
  ]),

  /**
   * Agents of other people that were let in, each by an address of its own. `key` is a fingerprint of that address, so
   * whoever reads this table cannot use it. `given`: arguments that every call gets and the agent never hears of.
   */
  guests: defineTable({
    key: v.string(),
    name: v.string(),
    given: v.any(),
    meta: v.any(),
    /** From then on the address opens nothing. Its last world stays a little longer, for a person to decide about. */
    expiresAt: v.number(),
    world: v.union(v.id("worlds"), v.null()),
    /** What the program of the agent calls itself. Nobody has checked that. */
    client: v.union(v.string(), v.null()),
    /** The words with which the agent asks a person to make its world real. */
    asked: v.union(v.string(), v.null()),
    /** How often it changed something in this world. */
    moves: v.number(),
  })
    .index("by_key", ["key"])
    .index("by_expiry", ["expiresAt"]),

  /** What an agent called in a world, for people to follow. Shortened, so that no agent can fill the table. */
  guestCalls: defineTable({
    guest: v.id("guests"),
    world: v.id("worlds"),
    tool: v.string(),
    args: v.string(),
    says: v.string(),
    ok: v.boolean(),
    at: v.number(),
  })
    .index("by_guest", ["guest"])
    .index("by_world", ["world"]),
});
