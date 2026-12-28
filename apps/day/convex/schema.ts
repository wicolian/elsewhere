// Two groups of tables. A day is made of `days`, `people`, `things`, `blocks` and `letters`, and every plan has its own
// copy of those. The desk is about plans, so it only exists for real.
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { FIRM, PLACE_KINDS } from "day-rules";
import { shopTables } from "./shop/tables";
import { teamTables } from "./team/tables";
import { weekendTables } from "./weekend/tables";

const words = <const Word extends string | number>(...all: Word[]) =>
  v.union(...all.map((one) => v.literal(one)));
const day = v.id("days");
const maybe = v.union(v.string(), v.null());

export const role = words("you", "adult", "child", "desk");
export const place = words(...PLACE_KINDS);
/** The apps a day can be texted from. */
export const channel = words("whatsapp", "imessage");
/** How far a mail of ours has come. `queued`: nobody has touched it. `sending`: it may be out already, so nobody sends it again. */
/** waiting: it speaks of somebody who has not said yes yet. */
export const mailState = words("waiting", "queued", "sending", "sent", "unsure", "failed");
/** The two toys that can ask for you by video. */
export const toy = words("blue", "pink");
/** Who pays for a model. Each has a limit of the same name. */
export const purse = words("modelSpend", "shopSpend");
export const letterState = words("held", "unneeded", "sending", "sent", "replaced", "yes", "no");

/**
 * `like`: the shape of the first plan that comes to the same day, give or take an hour, which is its own when it is the first.
 * `untrue`: why the name of the plan does not hold, when no plan could make it so.
 */
export const looked = v.object({ shape: v.string(), like: v.string(), untrue: maybe });

/** One thing that is different for one person: what, and how in a few words, with what it takes to draw it. `was`: where it stood before. */
export const shown = v.object({
  ...{ thing: v.string(), what: v.string(), how: v.string(), place },
  ...{ start: v.number(), end: v.number(), on: v.boolean() },
  was: v.union(v.number(), v.null()),
});

/** What a plan comes to, worked out in its copy after every change. */
export const outcome = v.object({
  problems: v.array(v.string()),
  changes: v.array(v.object({ says: v.string(), thing: v.string(), kind: v.string() })),
  letters: v.array(v.object({ to: v.string(), asks: v.boolean(), text: v.string() })),
  measure: v.object({
    problems: v.number(),
    kept: v.number(),
    moved: v.number(),
    handed: v.number(),
    dropped: v.number(),
    later: v.number(),
    asks: v.array(v.string()),
    tells: v.array(v.string()),
    slack: v.number(),
    free: v.number(),
    endsAt: v.number(),
    keptBig: v.boolean(),
    juggled: v.number(),
    trips: v.number(),
    helped: v.number(),
    lost: v.object({ work: v.number(), home: v.number() }),
  }),
  /** Two plans with the same shape are the same day. */
  shape: v.string(),
  /** What they asked of every plan and this one does not do, in a sentence. `never`: no plan can. Not there when it does it all. */
  unkept: v.optional(v.array(v.object({ wish: v.string(), says: v.string(), never: v.boolean() }))),
  /** What they said went wrong and this plan does nothing about, in their own words. Not there when it solves it all. */
  unsolved: v.optional(v.array(v.string())),
});
const thing = v.object({
  key: v.string(),
  title: v.string(),
  place,
  where: v.string(),
  start: v.number(),
  end: v.number(),
  doer: maybe,
  whose: v.optional(maybe),
  with: v.array(v.string()),
  weight: words(1, 2, 3),
  firm: v.array(words(...FIRM)),
  light: v.boolean(),
  state: words("on", "off", "later"),
  stuck: maybe,
  ride: v.optional(v.string()),
  early: v.optional(v.number()),
  sure: v.optional(v.literal(true)),
  whole: v.optional(v.literal(true)),
  due: v.optional(
    v.object({
      by: v.number(),
      to: maybe,
      begins: v.optional(v.literal(true)),
      shuts: v.optional(v.literal(true)),
    }),
  ),
  ours: v.optional(v.literal(true)),
  can: v.optional(v.array(v.string())),
  cannot: v.optional(v.array(v.string())),
  far: v.optional(v.object({ town: v.string(), minutes: v.number() })),
  lifts: v.optional(v.array(v.string())),
  off: v.optional(v.object({ from: v.number(), until: v.number(), why: v.string() })),
  after: v.optional(v.array(v.string())),
  taken: v.optional(v.literal(true)),
  within: v.optional(v.object({ from: v.number(), until: v.number() })),
  told: v.optional(v.string()),
  way: v.optional(v.object({ says: v.string(), open: maybe, fine: v.optional(v.array(v.string())) })),
  tells: v.optional(v.array(v.object({ to: maybe, name: v.string(), asks: v.boolean(), text: v.string() }))),
});
const person = v.object({
  key: v.string(),
  name: v.string(),
  role,
  side: words("home", "work"),
  ink: v.number(),
  met: v.optional(v.boolean()),
  helps: v.optional(v.literal(false)),
  note: v.optional(v.string()),
});
const block = v.object({
  key: v.string(),
  who: v.string(),
  from: v.number(),
  until: v.number(),
  where: maybe,
  /** The only place where they can't be. Null: they can be at home and nowhere else. */
  not: v.optional(maybe),
  why: v.string(),
  /** The thing they said no to, when it is a no. */
  about: v.optional(v.string()),
  only: v.optional(v.literal(true)),
});
/** What somebody who understands people made of a day, see `day-rules/src/friend`. */
const friend = v.object({
  problem: v.string(),
  facts: v.optional(v.array(v.string())),
  plans: v.array(
    v.object({
      says: v.string(),
      open: maybe,
      steps: v.array(
        v.object({
          do: v.string(),
          says: v.string(),
          thing: v.optional(v.string()),
          title: v.optional(v.string()),
          who: v.optional(v.string()),
          with: v.optional(v.string()),
          place: v.optional(v.string()),
          start: v.optional(v.number()),
          end: v.optional(v.number()),
        }),
      ),
    }),
  ),
  eight: v.optional(v.array(v.string())),
  fine: v.optional(v.array(v.string())),
  hour: v.optional(v.number()),
  solved: v.optional(v.literal(true)),
});
const shock = v.object({
  says: v.string(),
  add: v.array(thing),
  blocks: v.array(block),
  move: v.array(v.object({ thing: v.string(), start: v.number(), end: v.number() })),
  stuck: v.array(v.object({ thing: v.string(), why: v.string() })),
  travel: v.union(v.number(), v.null()),
  rides: v.optional(v.array(v.string())),
  gone: v.optional(v.array(v.string())),
});
/** What somebody asks of every plan: "not Dad", "home by 5". */
const asks = {
  spare: { kind: v.literal("spare"), who: v.string() },
  keep: { kind: v.literal("keep"), thing: v.string(), what: v.array(words(...FIRM)) },
  wait: { kind: v.literal("wait"), thing: v.string() },
  home: { kind: v.literal("home"), from: v.number() },
  free: { kind: v.literal("free"), from: v.number(), until: v.number() },
  drive: { kind: v.literal("drive") },
};
const wishes = <const Own extends Record<string, ReturnType<typeof v.string>>>(own: Own) =>
  v.union(
    v.object({ ...own, ...asks.spare }),
    v.object({ ...own, ...asks.keep }),
    v.object({ ...own, ...asks.wait }),
    v.object({ ...own, ...asks.home }),
    v.object({ ...own, ...asks.free }),
    v.object({ ...own, ...asks.drive }),
  );
export const wanted = wishes({});
const wish = wishes({ key: v.string(), says: v.string() });
/** `gone`: wishes of the day that do not count for this plan. */
const heard = v.object({ wishes: v.array(wish), gone: v.array(v.string()) });
/** One short question about something the reader could not know, with its answers ready to tap. No answer needs a model. */
export const question = v.object({
  key: v.string(),
  kind: words("unclear", "when", "howLong", "canItMove"),
  /** Their own words that it is about, or the name of the thing. */
  about: v.string(),
  thing: maybe,
  says: v.string(),
  answers: v.array(
    v.object({
      says: v.string(),
      does: v.object({ shock: v.union(v.null(), shock), loosen: maybe, wishes: v.optional(v.array(wanted)) }),
    }),
  ),
});
/** What a reader makes of somebody's words, a model or the rules. Nothing in it is believed before `words/check.ts` has looked. */
export const found = v.object({
  people: v.array(person),
  things: v.array(thing),
  /** When these people have no time. It replaces what the day knew of each of them. */
  busy: v.array(v.object({ who: v.string(), blocks: v.array(block) })),
  /** Shorter ways, when the hours they gave leave less time between two things than we allowed for. */
  travel: v.union(v.number(), v.null()),
  shock: v.union(v.null(), shock),
  wishes: v.optional(v.array(wanted)),
  unsure: v.array(v.string()),
  questions: v.optional(v.array(question)),
  /** What the rules took for a trouble, and whoever read all of it did not. `acts`: the news did something about it. */
  noTrouble: v.optional(v.array(v.object({ says: v.string(), acts: v.boolean() }))),
  /** What somebody who knows the day heard in the words: who does it now, and what is possible again. */
  eased: v.optional(
    v.array(
      v.object({
        thing: v.string(),
        does: v.optional(v.string()),
        drives: v.optional(v.string()),
        works: v.optional(v.literal(true)),
        off: v.optional(v.object({ from: v.number(), until: v.number(), why: v.string() })),
        by: v.optional(v.number()),
        ends: v.optional(v.number()),
      }),
    ),
  ),
});
/** What a calendar says about an event, as far as we care. Google's own words for the times, so they can go back unchanged. */
const when = v.object({ dateTime: v.string(), timeZone: maybe });
export const slot = v.object({ start: when, end: when, title: v.string(), free: v.boolean() });
const connection = v.union(
  v.null(),
  v.object({
    /** Composio's name for it. The tokens stay there, and never come here. */
    id: v.string(),
    state: words("waiting", "connected"),
    /** Comes back with the person who went to Google. Without it a connection is never used. */
    proof: v.string(),
  }),
);
export const pulled = v.object({ name: v.string(), args: v.record(v.string(), v.any()) });

export default defineSchema({
  days: defineTable({
    /** Who it belongs to: a browser, or an account. Only `access.ts` reads these three. */
    visitor: maybe,
    account: maybe,
    share: maybe,
    sample: maybe,
    midnight: v.number(),
    travel: v.number(),
    /** The same by taxi, while `travel` is what the bus takes. Left out when nobody has lost their car. */
    usual: v.optional(v.number()),
    /** The last thing that went wrong, in a sentence, and which of a sample's troubles have happened. */
    wrong: maybe,
    /** The letter somebody said no to, while that is the last thing that went wrong. */
    wrongBy: v.optional(v.id("letters")),
    /** What had gone wrong before somebody said no. It is still the reason for whatever is asked after that. */
    because: v.optional(v.string()),
    shocks: v.array(v.string()),
    /** What they ask of every plan. Each can be taken back by its key. */
    wishes: v.optional(v.array(wish)),
    /** Everything they typed that went wrong, one by one, and whether it changes anything in the day. */
    troubles: v.optional(v.array(v.object({ says: v.string(), acts: v.boolean() }))),
    /** How a friend understood it, and their first ideas. Not there when only the rules have read it. */
    friend: v.optional(friend),
    /** Whether the letters of a kept plan leave by themselves, through the owner's own mail. */
    byMail: v.optional(v.boolean()),
    /** The name its owner signs the messages with. */
    from: v.optional(v.string()),
    /** Whoever waits for you in a kept plan and is not in the day, so they get no letter. You tell them yourself. */
    yours: v.optional(
      v.array(v.object({ who: v.string(), thing: v.string(), says: v.string(), done: v.boolean() })),
    ),
  })
    .index("by_visitor", ["visitor"])
    .index("by_account", ["account"]),
  people: defineTable({ day, ...person.fields }).index("by_day", ["day"]),
  things: defineTable({ day, ...thing.fields }).index("by_day", ["day"]),
  blocks: defineTable({ day, ...block.fields }).index("by_day", ["day"]),
  letters: defineTable({
    day,
    to: v.string(),
    asks: v.boolean(),
    about: v.array(v.string()),
    text: v.string(),
    /** The words the rules wrote. While these stay the same, words of your own are left alone. */
    drafted: v.string(),
    state: letterState,
    note: maybe,
    at: v.number(),
    /** What a no to each thing in it means, in a sentence. */
    ifNo: v.optional(v.array(v.object({ thing: v.string(), says: v.string() }))),
    /** What is different for them, to be drawn on a day of their own. */
    shows: v.optional(v.array(shown)),
    /** The things they said no to, when that was not all of it. */
    cant: v.optional(v.array(v.string())),
    /** The owner has sent it on, with whatever they talk to that person. */
    passed: v.optional(v.boolean()),
    mail: v.optional(mailState),
    /** On a sample day you may answer for this person until then. After that the app does. */
    waits: v.optional(v.number()),
  }).index("by_day", ["day", "to"]),

  // ---- the desk ----
  /** The people an account keeps between days. No model ever sees more of them than the name. */
  contacts: defineTable({
    account: v.string(),
    name: v.string(),
    role,
    phone: maybe,
    email: maybe,
    saidNo: v.array(v.string()),
  }).index("by_account", ["account"]),
  /** What an account has connected. `user` is a name we made up, the only one Composio ever hears. */
  services: defineTable({
    account: v.string(),
    user: v.string(),
    calendar: connection,
    mail: connection,
    /** Somebody is writing to the calendar until then. */
    writing: v.union(v.null(), v.object({ lease: v.string(), until: v.number() })),
  }).index("by_account", ["account"]),
  /** Which event of the calendar a thing came from. */
  events: defineTable({
    day,
    thing: v.string(),
    event: v.string(),
    etag: v.string(),
    zone: v.string(),
    /** Who may change it: you alone, you but there are others in it, or somebody else. */
    whose: words("yours", "shared", "theirs"),
    /** The thing as it was when it came in. */
    from: v.number(),
    until: v.number(),
    where: v.string(),
    /** The event as it was then, as it is now as far as we know, and what we were about to make of it. */
    was: slot,
    now: slot,
    want: v.union(v.null(), slot),
    /** Why we left it alone the last time. */
    note: maybe,
    /** It was not in the calendar before we put it there. */
    ours: v.optional(v.boolean()),
    /** The connection it was last seen through. Another one may be somebody's other calendar. */
    link: v.optional(v.string()),
  }).index("by_day", ["day", "thing"]),
  visits: defineTable({ day, at: v.number() }).index("by_day", ["day"]).index("by_at", ["at"]),
  asks: defineTable({
    day,
    state: words("working", "ready", "kept", "stopped"),
    kept: maybe,
    startedAt: v.number(),
    readyAt: v.union(v.number(), v.null()),
    /** All eight are done, and one step is comparing them. */
    comparing: v.optional(v.boolean()),
    /** The action that thinks for them is still there, and compares them itself as soon as nobody is at work. */
    watched: v.optional(v.boolean()),
    /** The best of those that are settled, while the others try again. Nobody waits for those, and it stays our pick. */
    first: v.optional(v.id("agents")),
    /** How long it is of use, when that is longer than usual. */
    life: v.optional(v.number()),
  }).index("by_day", ["day"]),
  agents: defineTable({
    day,
    ask: v.id("asks"),
    index: v.number(),
    world: v.string(),
    /** Changes whenever somebody else takes over this agent's job. A late answer with an old lease counts for nothing. */
    lease: v.string(),
    /** Who does the job: a model, the rules, or a model's run from earlier. */
    mode: words("ai", "rules", "replay"),
    state: words("working", "done", "failed"),
    fixedByRules: v.boolean(),
    /** The rules went on from what a model had done in this copy. */
    begun: v.optional(v.boolean()),
    /** The model that thought for it, when that was not the one that thinks for all. */
    by: v.optional(v.string()),
    doing: v.string(),
    todo: v.union(v.array(pulled), v.null()),
    /** How often it planned, and how often it was asked for a different day. */
    plans: v.number(),
    again: v.number(),
    /** Somebody has opened it to keep it or to change it. From then on it stays the plan they read, and nobody makes it another one. */
    opened: v.optional(v.boolean()),
    outcome: v.union(outcome, v.null()),
    rank: v.union(v.number(), v.null()),
    /** What it looked like next to the other seven. Only true as long as the plan still has this shape. */
    looked: v.optional(looked),
    /** What it said last to whoever talks to it, and the day in its copy before that, to take it back. */
    said: v.optional(v.string()),
    /** The same in its own words, as it says them out loud. */
    aloud: v.optional(v.string()),
    was: v.optional(v.string()),
    /** What they have said to it that is to last, and the same before the last change. Nobody but its owner may know. */
    heard: v.optional(heard),
    heardWas: v.optional(heard),
    /** What they asked for last, while there is only an offer for it. */
    offered: v.optional(v.array(wanted)),
  })
    .index("by_day", ["day"])
    .index("by_ask", ["ask", "index"])
    .index("by_world", ["world"]),
  /** Money that was set aside for a model and not spent, until `purse.ts` counts it. */
  change: defineTable({ purse, amount: v.number() }),
  /** A toy that says a letter out loud, made by Hedra. Only the words it was made of may stand next to it. */
  films: defineTable({
    day,
    letter: v.id("letters"),
    toy,
    says: v.string(),
    state: words("making", "ready", "failed"),
    file: v.optional(v.id("_storage")),
  })
    .index("by_day", ["day"])
    .index("by_letter", ["letter"]),
  /** Words on their way to becoming a day. They are deleted the moment they have been read. */
  readings: defineTable({
    day,
    what: words("day", "trouble"),
    text: maybe,
    /** What could not be made out, in sentences for the person who wrote it. */
    unsure: v.array(v.string()),
    questions: v.optional(v.array(question)),
  }).index("by_day", ["day"]),
  /** A phone that texts for one day. The number is in this row and nowhere else, and goes the moment the link ends. */
  phones: defineTable({
    day,
    channel,
    number: maybe,
    state: words("asking", "waiting", "linked", "ending"),
    /** Words that prove the phone is theirs. They work once. */
    code: maybe,
    /** The number they text, and what Photon calls the loan of it. */
    line: maybe,
    assignment: maybe,
    /** The conversation, from the first words on. */
    space: maybe,
    /** Opens the day to look at, in the links it gets. */
    look: v.string(),
    /** What it was promised news of, and how that news begins. */
    waits: v.union(v.literal("reading"), v.id("asks"), v.null()),
    lead: maybe,
    /** The day as it stood when the last words came, so the answer can say what they changed. Gone with that answer. */
    was: v.optional(v.array(v.object({ key: v.string(), start: v.number(), state: v.string() }))),
    /** The plans it can choose from by number. A plan with another shape than was told is not the one they chose. */
    offer: v.union(
      v.null(),
      v.object({
        ask: v.id("asks"),
        at: v.number(),
        plans: v.array(v.object({ world: v.string(), shape: v.string() })),
      }),
    ),
    at: v.number(),
  })
    .index("by_day", ["day"])
    .index("by_number", ["number"])
    .index("by_code", ["code"])
    .index("by_space", ["space"])
    .index("by_assignment", ["assignment"])
    .index("by_state", ["state", "at"]),
  /** What somebody texted. The words go as soon as they are read. The answer stays until the next one, in case it never went out. */
  texts: defineTable({
    space: v.string(),
    message: v.string(),
    at: v.number(),
    words: maybe,
    answer: maybe,
  }).index("by_space", ["space", "at"]),
  replies: defineTable({ day, letter: v.id("letters"), token: v.string() })
    .index("by_day", ["day"])
    .index("by_token", ["token"])
    .index("by_letter", ["letter"]),
  ...shopTables,
  ...teamTables,
  ...weekendTables,
  /** A calendar that is followed (`google/sync.ts`): when we looked, and when we look again. One for each account. */
  syncs: defineTable({
    account: v.string(),
    on: v.boolean(),
    /** Where they are, as their browser says. Without it we don't know when their day begins. */
    zone: maybe,
    /** When they were last here. Nobody's calendar is read for somebody who has stopped coming. */
    seenAt: v.number(),
    syncedAt: v.union(v.null(), v.number()),
    /** When to look again. Null: not before they are back. */
    nextAt: v.union(v.null(), v.number()),
    /** The look that is under way. What any other one brings back is out of date. */
    run: maybe,
    /** Google's word for "since the last time", and when and for which day we last read all of it. */
    since: maybe,
    readAt: v.number(),
    from: v.number(),
    noRoom: maybe,
    /** The evening before this day we went through it once. */
    rehearsed: v.optional(v.number()),
    /** The days it follows. One that is deleted here is not made again. */
    days: v.array(v.object({ midnight: v.number(), day, isOurs: v.boolean() })),
  })
    .index("by_account", ["account"])
    .index("by_next", ["nextAt"]),
});
