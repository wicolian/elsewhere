// The tables of `/what-if`: a weekend that a few people share. Only `weekendThings` is ever different inside a what if. The
// others are about the people and their what ifs, so they only exist for real.
import { defineTable } from "convex/server";
import { v } from "convex/values";
import { LINES } from "./lines";

const words = <const Word extends string>(...all: Word[]) => v.union(...all.map((one) => v.literal(one)));
const weekend = v.id("weekends");

export const person = words("mia", "dad", "jo");
export const line = words(...(Object.keys(LINES) as (keyof typeof LINES)[]));
/** draft: only whoever began it knows. shown: the other one sees it too. The rest are ways to end. */
export const ifState = words("draft", "shown", "real", "undone", "no", "back", "over", "same");

export const weekendTables = {
  weekends: defineTable({
    /** played: our Dad answers by himself. person: somebody holds his phone. */
    dad: words("played", "person"),
    /** Somebody has his phone, but it is gone. Our Dad answers for as long as that lasts. */
    standsIn: v.optional(v.boolean()),
    /** Whoever began the weekend is Dad as well, on the same screen. Then no other phone is his. */
    isHere: v.optional(v.boolean()),
    /** Jo adds a cake for real, once, while somebody looks at a what if. */
    cake: words("no", "coming", "there"),
    /**
     * What our Dad said last. `n` counts, so that the same line can come twice. With `words` it is no line from a clip, but an
     * answer to what you said to him. Only his own phone hears of it.
     */
    said: v.union(v.null(), v.object({ line, n: v.number(), words: v.optional(v.string()) })),
    /** The last things you and our Dad said to each other, in your own words. It goes when the weekend goes. */
    chat: v.optional(v.array(v.object({ by: words("mia", "dad"), says: v.string() }))),
    /** How often dinner was put on top of something of his. */
    refused: v.number(),
    at: v.number(),
  }),
  /** Whoever keeps this secret is that person in that weekend. One person can have more than one phone. */
  weekendSeats: defineTable({
    weekend,
    person,
    secret: v.string(),
    /** A phone that came over a link and is not here right now. */
    away: v.optional(v.boolean()),
  })
    .index("by_secret", ["secret"])
    .index("by_weekend", ["weekend"]),
  /** Hands somebody's side of the weekend to one more phone, once. */
  weekendLinks: defineTable({
    weekend,
    person,
    token: v.string(),
    usedBy: v.union(v.string(), v.null()),
    /** When the phone that used it was last heard of. It is here and not on the seat, so that nobody's screen asks again for it. */
    heardAt: v.optional(v.number()),
  })
    .index("by_token", ["token"])
    .index("by_weekend", ["weekend"]),
  weekendThings: defineTable({
    weekend,
    name: v.string(),
    toy: v.string(),
    /** Everybody who is in it. With one name it is private: nobody else ever hears of it. */
    who: v.array(person),
    /** Who added it later on. */
    by: v.union(person, v.null()),
    /** Minutes after Saturday began, so Sunday at one in the morning is 1500. */
    at: v.number(),
    minutes: v.number(),
    /** They skip it this time. */
    off: v.boolean(),
  }).index("by_weekend", ["weekend"]),
  weekendIfs: defineTable({
    weekend,
    by: person,
    to: person,
    world: v.string(),
    state: ifState,
    /** The other one has it on their screen, or had. */
    opened: v.boolean(),
    /** The thing that was moved last. */
    last: v.id("weekendThings"),
    /** A yes is to one exact picture, and worth nothing once something in it has moved. `skip`: and whatever is in my way is off. */
    yes: v.array(v.object({ who: person, picture: v.string(), skip: v.boolean() })),
    endsAt: v.number(),
    closed: v.union(
      v.null(),
      v.object({
        at: v.number(),
        by: v.union(person, v.null()),
        moved: v.array(v.object({ thing: v.id("weekendThings"), was: v.number(), now: v.number() })),
        skipped: v.array(v.id("weekendThings")),
      }),
    ),
  }).index("by_weekend", ["weekend"]),
  /** Where somebody holds something right now, from 0 to 1 across the board. */
  weekendHands: defineTable({
    weekend,
    by: person,
    /** The tab it is in. All others show it. */
    tab: v.string(),
    on: v.union(v.id("weekendIfs"), v.null()),
    thing: v.id("weekendThings"),
    /** From the first hour to the last, and from the top of Saturday to the end of Sunday: 0 to 1. */
    x: v.number(),
    y: v.number(),
    at: v.number(),
  }).index("by_weekend", ["weekend"]),
  /** What you had a toy say, on film. It goes with the weekend, or a week after a real person got the link to it (`ask.ts`). */
  weekendFilms: defineTable({
    weekend,
    toy: words("blue", "pink"),
    says: v.string(),
    state: words("making", "ready", "failed"),
    file: v.optional(v.id("_storage")),
    /** Its voice, which is there long before the film. */
    voice: v.optional(v.id("_storage")),
    /** The link for a real person, what came back over it, and when all of it goes. */
    token: v.optional(v.string()),
    until: v.optional(v.number()),
    isOpened: v.optional(v.boolean()),
    answer: v.optional(v.object({ yes: v.boolean(), says: v.string() })),
  })
    .index("by_weekend", ["weekend"])
    .index("by_token", ["token"]),
};
