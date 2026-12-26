// The tables of `/team`. The first seven are a made-up team anybody with its link is in. Their day itself is a day like any
// other, in the tables of a day. The last two are real teams: people with an account, and what each lets the others see.
import { defineTable } from "convex/server";
import { v } from "convex/values";
import { TEAM_WAYS } from "day-rules";

const words = <const Word extends string>(...all: Word[]) => v.union(...all.map((one) => v.literal(one)));
const town = v.id("towns");
const maybeText = v.union(v.string(), v.null());

export const way = words(...TEAM_WAYS);
export const role = words("admin", "member");
export const shows = words("busy", "titles");
export const pulled = v.object({ name: v.string(), args: v.record(v.string(), v.any()) });
/** What a plan comes to for each of them. */
export const outcome = v.object({
  problems: v.array(v.string()),
  changes: v.array(v.string()),
  loads: v.array(
    v.object({
      who: v.string(),
      busy: v.number(),
      extra: v.number(),
      endsAt: v.union(v.number(), v.null()),
      later: v.number(),
    }),
  ),
  asks: v.array(
    v.object({ who: v.string(), asks: v.boolean(), things: v.array(v.string()), text: v.string() }),
  ),
  /** Why its name does not hold, when no plan could make it so. */
  untrue: maybeText,
  /** Its price in one line, and the name it earned. Plans from before 26 December have none. */
  cost: v.optional(
    v.object({
      ...{ says: v.string(), name: v.string(), gone: v.number(), moved: v.number() },
      takers: v.array(v.string()),
    }),
  ),
});

export const teamTables = {
  towns: defineTable({ token: v.string(), day: v.id("days") }).index("by_token", ["token"]),
  /** Who has a town open. `visitor` stays here: the others only ever get the cap. */
  townGuests: defineTable({
    town,
    visitor: v.string(),
    cap: v.number(),
    /** Where they point, from 0 to 1 across the town. */
    x: v.union(v.number(), v.null()),
    y: v.union(v.number(), v.null()),
    looksAt: v.union(way, v.null()),
    /** When they last said something, and whether they left since. */
    at: v.number(),
    left: v.boolean(),
  })
    .index("by_town", ["town", "at"])
    .index("by_visitor", ["town", "visitor"]),
  /** Something went wrong, and eight plans were made for it. */
  townRounds: defineTable({
    town,
    says: v.string(),
    state: words("working", "ready", "kept", "stopped"),
    kept: v.union(way, v.null()),
  }).index("by_town", ["town"]),
  townPlans: defineTable({
    town,
    round: v.id("townRounds"),
    way,
    world: v.string(),
    state: words("working", "done", "failed"),
    doing: maybeText,
    todo: v.union(v.array(pulled), v.null()),
    /** When the last lever was pulled. */
    moved: v.optional(v.number()),
    outcome: v.union(outcome, v.null()),
  })
    .index("by_town", ["town"])
    .index("by_round", ["round"]),
  /** What came out the last time somebody thought about this very day. Everybody in these towns is made up. */
  townThoughts: defineTable({
    day: v.string(),
    found: v.array(v.object({ way, pulls: v.array(pulled) })),
  }).index("by_day", ["day"]),
  /** What people are asked once a plan is kept. `told` needs no answer. `replaced`: a later plan asks for something else.
   * `held`: to be told once everybody who is asked has said yes. */
  townAsks: defineTable({
    town,
    who: v.string(),
    things: v.array(v.string()),
    text: v.string(),
    state: words("sent", "yes", "no", "told", "replaced", "held"),
    /** Nobody answers for this one but a visitor. */
    waits: v.boolean(),
  }).index("by_town", ["town"]),
  /** Who did what. `by` is a cap, and null when it was one of the made-up people. */
  townNews: defineTable({ town, by: v.union(v.number(), v.null()), says: v.string() }).index("by_town", [
    "town",
  ]),

  // ---- real teams ----
  teams: defineTable({ name: v.string(), invite: maybeText }).index("by_invite", ["invite"]),
  teamMembers: defineTable({
    team: v.id("teams"),
    account: v.string(),
    name: v.string(),
    role,
    shows,
    ink: v.number(),
  })
    .index("by_team", ["team"])
    .index("by_account", ["account", "team"]),
};
