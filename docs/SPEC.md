# Elsewhere

**Your day just fell apart. Here are eight that still work.**

Say what is on today and what went wrong. Your day is a little paper town along a road, morning to night. Eight
planners each fix the whole day in their own live copy of it: AIs when a model is on, plain rules when not. Walk into
one, change it by hand, pick it. Only then does anything move and only then is anybody told. The people it needs
answer from a link, and the road changes while you look.

Under it is a Convex component, also called Elsewhere, that gives a running Convex app living copies of itself, called
worlds. Any Convex app can use it. The day is the app we built to prove it on something people need.

## The problem it solves

One thing goes wrong (a child is ill, the car will not start, a meeting moves) and it breaks five others. You spend an
hour working out who to tell and what gives. A chatbot offers one idea in words, or acts and leaves you hoping. Here you
see whole days side by side, every one is checked by plain code and not by the AI, and nothing leaves before you say so.

What we promise on screen must be true:

- "Still works" means the checker in `packages/day-rules` found no problem left. The AI never marks its own work.
- A plan that needs somebody's yes says so, by name. We never pretend a dentist has a free slot.
- When the eight follow rules and not a model, the page says that.

## The four ideas

1. **A world costs nothing to open.** Opening one stores a number. Reads mix the real rows (as they were at the fork)
   with the world's own rows. Writes stay in the world.
2. **Merge the decision, not the dream.** A plan is made in a *decision* world. To see how it would go, open a *dream*: a
   child of the decision with its clock moved on. The dream is thrown away. Only the decision merges.
3. **The outside world waits.** Letters, emails and scheduled jobs made inside a world are held. They go out once, when
   the world merges, or never.
4. **Every world has its own clock.** `ctx.now()` is the real time in reality and the world's time in a world.

## Words we use

| Word | Meaning |
|---|---|
| reality | The app's real tables. Never call it "main" or "prod". |
| world | One copy. `decision` or `dream`. |
| open / merge / discard | Verbs for a world. |
| clash | The same field changed in reality and in the world. Nothing merges until it is settled. |
| held | An outside effect waiting for the merge. |

Copy rules everywhere (UI, README, errors): plain words, sentence case, active verbs, no em or en dashes, no middle
dots, no all-caps labels, no arrows stuck on the end of buttons.

## Repo

| Folder | What | Owner |
|---|---|---|
| `packages/elsewhere` | the engine: component, client, React | engine |
| `packages/day-rules` | what a day is, the checker, the levers, the rule planner, the reader. Pure: no Convex, no DOM, no `Date.now()`, no `Math.random()` | rules |
| `apps/day/convex` | the backend: tables, mutations, agents, letters | backend |
| `apps/day/src` | the screens and the paper town | screens |
| `examples/convex-tour-chat` | Elsewhere in one of Convex's own demos | engine |

Edit only the folder you own. If a contract below must change, change this file in the same edit and say so in your report.
Work with pnpm, TypeScript strict, ESM. No `any` in public types. Never commit secrets.

## The site: a whole product, not a demo page

| Path | What | Sign-in |
|---|---|---|
| `/` | The landing page: what it is, the town live in the first screen, how it works, what we checked, for developers | no |
| `/demo` | A sample day, the full product. One tap from the landing page | no, ever |
| `/new` | Say your own day, by voice or in words | no |
| `/day/:id` | One day: the town, what went wrong, the eight, the letters | owner, or a link made on purpose |
| `/days` | Your days and your people | yes |
| `/sign-in`, `/callback` | WorkOS AuthKit | |
| `/r/:token` | The page a person gets from a letter | no |
| `/docs/*` | Guides for people, and the engine: install, API, how it works, limits, numbers | no |
| `/privacy` | What we keep, for how long, how to delete it. Short and true | no |

Sign-in never stands in front of the product. It is asked for once, when there is something worth keeping: "Keep this day
and your people". What an account gives you: days that are not deleted after 48 hours, the same day on your phone and
laptop, and your people remembered (name, how to reach them, what they said no to), so tomorrow is one sentence.

Every page is a real page: its own title, a loading state, an empty state, an error state with a way out, a 404, keyboard
and screen reader support, reduced motion, phone first.

---

## Contract 1: the engine (`packages/elsewhere`, npm name `convex-elsewhere`)

### Install

```ts
// convex/convex.config.ts
import elsewhere from "convex-elsewhere/convex.config";
app.use(elsewhere);

// convex/elsewhere.ts
import { createElsewhere } from "convex-elsewhere";
import { components } from "./_generated/api";
import schema from "./schema";
export const { query, mutation, action, internalQuery, internalMutation, internalAction, worlds } =
  createElsewhere(components.elsewhere, schema, { labels: { "letters:send": ({ to }) => `Send the letter to ${to}` } });
```

Then an app changes one import per file: `./_generated/server` becomes `./elsewhere`. Its functions now accept a hidden
optional `world` argument and work in any world. With no `world` they behave exactly as before. A function that declares
an argument of its own called `world` is about worlds: it runs in reality and gets the id like any other value.

`labels` is optional and names scheduled jobs for people, by function. A job without one reads "Run letters:send".

`npx convex-elsewhere check [folder]` lists every function that still writes through Convex's own builders, with its line,
and exits with 1 when there is one. `// elsewhere-ignore: reason` above a function says it is meant to be like that.

### Inside a wrapped function

- `ctx.db`: same types as Convex's own reader and writer. In a world, `get`, `query().withIndex/order/filter/collect/take/
  first/unique/paginate/for await`, `insert`, `patch`, `replace`, `delete`, `normalizeId` all work.
- `ctx.now(): number`
- `ctx.world: World | null`
- `ctx.effect(kind, { label, payload, run })`: `run` is a function reference (action or mutation). Reality: scheduled at
  once. World: held. `label` is a sentence a person can read, because the merge screen shows it.
- `ctx.scheduler.runAfter / runAt / cancel`: Reality: unchanged. World: kept in the world and run on the world's clock by
  `worlds.advance` (wrapped mutations), or held as an effect (actions).
- `ctx.runQuery / runMutation / runAction` pass the world along to every function of the app. In a world, a mutation or
  action of another component throws, because it would act for real. Its queries work and see it as it is now.
- `ctx.storage` can read in a world: `getUrl`, `getMetadata`, `get`. Everything on it that writes, vector search, text search and `ctx.db.system` inside a world throw `ElsewhereError` with code
  `NOT_IN_A_WORLD` and a sentence saying what to do instead. The other codes are `WORLD_NOT_FOUND`, `WORLD_CLOSED`,
  `DREAMS_DO_NOT_MERGE` and `UNKNOWN_TABLE`. `error.data.code` reaches the browser.

### `worlds` (used inside the app's own functions, so the app decides who may call it)

```ts
worlds.open(ctx, { name, kind?: "decision" | "dream", from?: WorldId, meta?, clock?, ttl? /* ms, a day. Infinity keeps it */ }): Promise<WorldId>
worlds.get(ctx, id): Promise<World | null>
worlds.list(ctx, { parent?, state?, limit? }): Promise<World[]>
worlds.diff(ctx, id?): Promise<{ changes: Change[]; effects: HeldEffect[]; counts: { added, changed, removed, held } }>  // both lists oldest first
worlds.preview(ctx, id?): Promise<{ clashes: Clash[] }>             // what merge would say right now, live in a query
//   diff and preview without an id mean the world the function runs in
worlds.refresh(ctx, id): Promise<{ clashes: Clash[] }>              // catch up with what it was opened from
worlds.merge(ctx, id, { settle?: Record<ClashKey, "reality" | "world"> }): Promise<
  | { ok: true; added; changed; removed; sent; ids: Record<string, string> }
  | { ok: false; clashes: Clash[] }>
worlds.discard(ctx, id): Promise<void>                              // also discards children; cleans up in batches
worlds.advance(ctx, id, { to: number }): Promise<{ ran: number; done: boolean }>   // runs due held jobs in clock order
worlds.setClock(ctx, id, ms): Promise<void>

type Change  = { table; id; op: "added" | "changed" | "removed"; fields: { [field]?: { from; to } }; doc; madeAt: number }
//   from worlds.diff it is a union by table, from the app's schema: check `table` and `doc` and `fields` have their types
type Clash   = { key: ClashKey; table; id; field: string | null; base: Value; reality: Value; world: Value; why: "both-changed" | "removed-in-reality" | "removed-in-world" }
type HeldEffect = { id; kind; label; payload: Value; at: number /* due, on the world's clock */; madeAt: number /* real time */ }
type World   = { id; name; kind; parent: WorldId | null; state: "open" | "merged" | "discarded"; openedAt; asOf; expiresAt; clock; meta }
//   asOf: the moment it shows of what it was opened from. When it opened, or its last refresh
```

Merge is one transaction: every row and every held effect, or nothing. Merging a dream throws `DREAMS_DO_NOT_MERGE`.
A decision merges only into what it was opened from. `clashes` holds only what `settle` does not answer yet. `ids` maps the
id each new row and each job had in the world to the one it has now. `worlds.open` called inside a world opens from it.

A refresh keeps the world's own changes. A field both sides changed keeps the world's value and stays a clash until a merge
settles it. The clock does not move, and the `ttl` starts again. Worlds opened from the refreshed one do not move with it:
they go on seeing what they saw until they are refreshed themselves.

### How it works

- Component tables: `reality { epoch, open }`, `worlds { name, kind, state, parent, forks, openedAt, asOf, ttl, clock, meta,
  epoch, open }`, `history { scope, table, docId, epoch, before, field, value }`, `overlay { world, table, docId, doc, base }`,
  and one table for everything held, `held { world, kind, label, payload, run, at, ticket, state, inherited }`. The component
  cannot see the app's tables; the client half runs in the app and does the mixing.
- Every scope counts the worlds that left it. That count is its epoch. `forks` lists where a world left its parent, where
  that one had left its own, and so on up to reality. Each world has its own list, so a refresh moves no other world.
  The entry for reality also has `filedBy`: the fields its history is filed by from then on, as "table.field".
- History keeps a row once per epoch, and in reality once for each place it was in or came to. `field` is the first field of
  an index, `value` what the row has there. A world that reads one place looks at nothing else, so what others change
  elsewhere does not make it run again. Real mutations only read the counter and never conflict with each other over it.
- `scope` is `"reality"` or a world id, so a world can be opened from a world. A child sees its parent as of the fork,
  and reality as of the parent's fork.
- Copy on write: a real write saves the old row to `history` only while some world is open. When no world is open, a real
  mutation pays one small read. When the last world closes, history is cleared in batches.
- A world read merges two sorted streams: the real index (lazy) and the world's changed rows (sorted in memory). `take(10)`
  on a table of 100,000 rows must not read 100,000 rows.
- A job waiting in a world is also waiting in the worlds opened from it, so a dream runs what its decision scheduled.
- New rows in a world get real-format ids (insert then delete in the same transaction), so `v.id()` passes. Merge inserts
  them for real and rewrites every reference.
- One component call for each place or row a function asks for, then cached. After 16 rows of a table one by one, it asks for
  all changes of the table instead.

### React (`convex-elsewhere/react`)

`<World id={worldId | null} closed={<Something />}>` plus `useQuery`, `usePaginatedQuery`, `useMutation`, `useAction` that pass the nearest world.
Any screen of the app, unchanged, shows any world. When the world closes, or was never there, the screens inside keep their
last answer until `closed` (or nothing) takes their place. No query throws on the server or in the browser. To make that
so, the hooks send `world: { onScreen: id }`. A plain id, over HTTP or from another function, still gets `WORLD_CLOSED`.

---

## Contract 2: a day (`packages/day-rules`)

A `Minute` is minutes after midnight of the day, in the person's own time. 8:40 is 520. It may pass 1440.

```ts
type PlaceKind = "home" | "work" | "school" | "clinic" | "food" | "cafe" | "shop" | "gym" | "pool" | "park" | "party"
  | "airport" | "station" | "online" | "salon" | "garage" | "stage" | "hotel" | "worship" | "other";      // PLACE_KINDS
type Person = {
  key: string; name: string; role: "you" | "adult" | "child" | "desk" /* a business, or a customer */;
  side: "home" | "work";    // who to ask for what: your dad does not give your pitch, a colleague does not fetch your child
  ink: number /* 0..7 */ };
type Thing = {
  key: string; title: string; place: PlaceKind;
  where: string;            // tells two places of one kind apart ("Leo's school"). Same place and where: no travel between them
  start: Minute; end: Minute;
  doer: string | null;      // the person who has to be there. null: nobody yet, which is a problem
  with: string[];           // everyone else in it
  weight: 1 | 2 | 3;        // 3: what today is about
  firm: ("time" | "who" | "place" | "today")[];   // what nobody can change: when (a flight), who goes (your own dentist),
                            // where (a swim), that it happens today (a child is waiting: dropping it is a problem)
  light: boolean;           // you only have to be there (a child asleep, waiting for the plumber): something else fits, there or online
  state: "on" | "off" | "later";   // off: dropped. later: another day
  stuck: string | null;     // why it cannot happen as it stands ("The flight is cancelled"). A problem until its time or place changes
};
type Block = { key: string; who: string; from: Minute; until: Minute; where: string | null; why: string };
//   where null: can do nothing. where set: has to be at that place, and can still do things there or online
//   from and until both now: that is where this person is right now. applyShock adds it for you when every way takes longer
//   Everything at your own home has where: HOME ("Home")
type Day = { minute: Minute; travel: number /* minutes between two places */; wrong: string | null /* what went wrong, letters start with it */;
  people: Person[]; things: Thing[]; blocks: Block[] };
type Shock = { says: string; blocks: Block[]; add: Thing[]; move: { thing: string; start: Minute; end: Minute }[];
  stuck: { thing: string; why: string }[]; travel: number | null };

applyShock(day, shock): Day       // a shock told late starts late: nothing it brings begins in the past
//   what a shock moves is firm in time from then on. A thing that has begun keeps its start
problems(day, before?): Problem[] // [] means the day works. Only what is still ahead of day.minute counts
//   before: the day it was made from. With it the checker also catches what a change did wrong: a thing moved into the past, or to
//   where you can't be yet, a thing given to somebody who can't do it for you, and somebody on the wrong side of a train or a flight
type Problem = { kind: "clash" | "travel" | "blocked" | "stuck" | "nobody" | "past"; things: string[]; who: string | null; at: Minute; says: string };

LEVERS: move, shorten, hand, split, drop, later, goOnline, atHome, add, restore
//   each { name, title, says /* one sentence for the model */, args /* zod object */, pull }. Times in args are Minutes
pull(day, name, args): { day: Day; says: string }                           // throws LeverError with a sentence
changedRows(before, after): { people; things; blocks }   // the rows to write. An untouched row keeps its identity

changes(before, after): { says: string; thing: string; kind }[]             // "Dad picks up Leo instead of you"
letters(before, after, { why?, noes? }): { to: string; asks: boolean; about: string[]; text: string }[]   // one per person, never two
//   why: the reason you give, when it is not the last thing that went wrong. noes: who said no before, and gets a thank you
toTell(before, after): { who; thing; says }[]     // people who are not in the day, so there is no letter: "Look for a later flight"
measure(before, after): { problems; changed; kept; moved; shifted; handed; takenOver; dropped; later; keptBig; gaveUpBig;
  asks: string[]; tells: string[]; outside; favours; letDown; helped; heaviest; handovers; juggled; trips; work; slack; free; endsAt; extra; fidgets; lost }
//   asks, tells, letter.to: person keys. letter.about: thing keys. Each field has its own sentence in measure.ts
//   slack: how many minutes over every stop can run before something breaks. free: your free minutes from now to 10 pm
//   juggled: things you do while you also look after something. trips: stops away from home. lost: { work, home } weight given up
//   keptBig: same time, same place, same person, not shorter. helped: minutes others take off your hands. work: your minutes for work

TEMPERS: 8 of { key, name, says, brief /* for the model */, keeps(measure): boolean /* does the plan do what the name says */,
  does(measure): number /* how far, in minutes */, weigh(measure): number /* lower is better */ }
plan(day, temper.key): { pulls: { name; args }[]; day: Day }    // the rule planner: no model. Deterministic
promise(temper.key, before, after): string | null   // one sentence when a plan does not do what its name says. `before`: always the same object
read(text, { minute, day? }): Reading   // the rule reader for "9 standup, 11 dentist, pick up Leo at 3". Never throws, about 0.2 ms
//   day: the day it is said about, so "the 11 moved to 3" finds its thing
Reading { day: Day;                     // the day with everything new in it. What went wrong is not in it yet: applyShock(day, shock)
  shock: Shock | null;
  pieces: { from; to; thing: key | null; guessed: ("half" | "start" | "end")[] }[];   // which text became which thing. null: it says what went wrong
  unsure: { from; to; kind: "left out" | "guessed"; says }[] }                          // what it did not take, or took one way of two
SAMPLES: { key, name, says, day, shocks: (Shock & { key })[] }[]   // ready to use with no model. The first is the front page
nowIn(day), clock(minute), nameOf, nameThing, doThing, inside, list, without   // the same words everywhere: "9:05 am", "lunch with Dad"
```

What a plan does:

- It ends with `problems(day) = []` whenever a plan can. When none can, all eight show the best there is, and `problems` says what is left.
- The eight are clearly different when the day has room for it: at least 13 things and other people together. On a smaller day some agree.
- No change without a reason. When nothing broke, nothing changes. Somebody who said no gets nothing more to do. Whoever has their birthday,
  or is only in a call today, gets asked when nothing else works. This is the planner's manners: by hand, you may still ask anybody.

What the rules know about a day:

- Colleagues take work, family and friends take the rest. Your teeth, your exam and your side of a call stay yours.
- The name of a thing says what it can do. A meeting can go online, a swim can't. A school run has its hour, and a child waits for it.
- Order: pack before the flight, revise before the exam, check in at the airport before you board. A hotel has no such order.
- A train makes two towns: the way out, what you do there, the way back. Without the way out nobody is there. A child's school is where you live.
- One cancelled flight or train has a later one. On a strike there is none all day.
- Somebody else's party, wedding, funeral, concert or match goes on without you. It never moves, you can only miss it.
- Nobody is anywhere sooner than the way takes. You are at your last thing, or at home. Where others are right now, nobody knows.
- A business can serve two people at once. A bride can't be in two places.

Everything a person reads (`says`, `text`) follows the copy rules above and talks to "you".

A letter asks when it needs an answer: somebody takes over a thing, or a thing with other people in it gets a new time, a new
place or another day. It only tells when something is dropped. A letter to a business asks for another day, it never claims one.

## Contract 3: the backend (`apps/day/convex`)

Every table has `day: v.id("days")` and an index starting with it. `visitor` is a random token the browser makes and keeps.
Every mutation wants it, and no query ever returns it. A sample day is open to whoever has its link. A person's own day
answers only to its owner, or to a link they made on purpose. Own days are deleted 48 hours after the last visit.

The app's tables: `days`, `people`, `things`, `blocks`, `letters`. Worlds copy these. The desk's tables (`asks`, `agents`,
`replies`, limits, readings, `services`, `events`, `phones`, `texts`) are about worlds, so they never live inside one.

`days.midnight` is the time of local midnight in ms, so the minute is `(ctx.now() - midnight) / 60000` in reality and in
every world. A sample day sets it so that it is 8:41 when you arrive.

| Function | Kind | What |
|---|---|---|
| `days.start({ visitor, sample?, midnight? })` | mutation | a fresh day. Returns its id. `midnight` may be up to a week ahead: the minute is then below zero, and letters say which day they mean |
| `days.view({ day, visitor?, share? })` | query (world-aware) | the `Day` plus `now`, `midnight`, `sample`, `owner`, `shared`, `troubles`, the letters, `reading` (somebody's words are being read) and `unsure` (what could not be made out). Only the owner gets a letter's `token`, and its `reach` (`{ phone, email }` or null) when they keep somebody of that name |
| `days.here`, `days.forget`, `days.share({ ..., on? })` | mutation | presence (returns the server's time), delete now, make or take back a link (returns it, or null) |
| `read.day({ day, visitor, text })` | mutation | turns words into people and things. The rule reader goes first, so you get the day you saw while you typed. A model is asked only when the rules were not sure of something. `days.view` says `reading` until it is done, 12 seconds at most, and `unsure` holds what is left to ask |
| `shocks.sample({ day, visitor, shock })`, `shocks.tell({ day, visitor, text })` | mutation | something goes wrong. `tell` reads your words the way `read.day` does. Both close the open plans |
| `levers.*({ day, visitor, ... })` | mutation (world-aware) | every lever of `day-rules`. The person's own edits and the agents' tools are these same functions |
| `letters.write({ day, visitor, to, text })` | mutation (world-aware) | change the words before they go |
| `ask.start({ day, visitor })` | mutation | opens 8 decision worlds and starts 8 agents. Returns the ask id. Replaces an open one |
| `ask.current({ day, visitor?, share? })` | query | the id of the day's latest ask, or null |
| `ask.view({ ask, visitor?, share? })` | query | its state (`working`, `ready`, `kept`, `stopped`) and per agent: name, says, world, state, mode, what it is doing in words, measure, changes, letters, rank, fixedByRules. `mode` is `ai`, `rules` or `replay` (a model's run, recorded earlier) |
| `ask.review({ world, visitor?, share? })` | query | held letters and live clashes |
| `ask.keep({ world, visitor, settle? })`, `ask.stop` | mutation | merge one and discard seven, or throw all away |
| `replies.view({ token })`, `replies.answer({ token, answer, note? })` | query, mutation | the page a person gets from a letter. No sign-in. It shows that person's part of the day and nothing else |
| `voice.token({ visitor })` | action | `{ token, seconds }` for speaking your day. Without a key it says that speaking is off |
| `voice.on()` | query | whether speaking is set up |
| `calendar.on()` | query | `{ calendar, mail }`: what can be connected here at all |
| `calendar.state()` | query | `{ calendar, mail }`, each `none`, `waiting` or `connected`. Null when nobody is signed in |
| `calendar.connect({ what, back })` | action | `{ url }` of Google's page. `what` is `calendar` or `mail`, `back` a page of this site. The browser comes back to it with `arrived` in the address |
| `calendar.arrived({ proof })` | action | call it with that `arrived`. Only now it is connected, and only for the account that began it. Returns `calendar` or `mail` |
| `calendar.disconnect({ what })` | mutation | of no use to us from now on, and deleted at Composio right after |
| `calendar.bring({ day?, midnight?, zone })` | action | the events of that day become things. `{ day, added, left, offers }`: `left` says in sentences what did not come along, `offers` are `{ name, email }` of people the account does not keep yet. The same `midnight` again gives the same day, with what is new |
| `calendar.due({ day })` | query | `{ connected, writing, changes, waiting, byHand, written }`. The three lists hold `{ thing, says }`. Null when the account that is signed in does not keep this day |
| `calendar.write({ day })`, `calendar.putBack({ day })` | action | write what `changes` says, or put everything we wrote back to what it was. `{ written, left }` |
| `letters.byMail({ day, on })` | mutation | the messages of a plan you keep leave by themselves, to everybody whose address you keep. `days.view` says `byMail`, and each letter has `mail`: null, `sending`, `sent`, `unsure` or `failed` |
| `texting.on()` | query | the apps a day can be texted from here: `whatsapp`, `imessage`, both or none |
| `texting.pair({ day, visitor, channel, number })` | action | borrows a number for this phone to text. Refuses with a sentence: no country code, too many tries, all numbers taken |
| `texting.link({ day, visitor })` | query | null, `{ state: "waiting", channel, line, words }` or `{ state: "linked", channel }`. Never the phone's own number |
| `texting.unlink({ day, visitor })` | mutation | the phone's number is deleted, and the borrowed one goes back |
| `account.me()` | query | who is signed in, or null |
| `account.claim({ visitor })` | mutation | right after sign-in: this browser's own days now belong to the account. Sample days stay out of it |
| `account.days()` | query | the account's days, newest first, each with one line of what happened |
| `account.people()`, `account.savePerson`, `account.forgetPerson` | query, mutation | the people you can ask, kept between days |
| `account.remove()` | mutation | deletes the account's days, people and letters, all of it |

Sign-in is WorkOS AuthKit through Convex (`convex/auth.config.ts`, `authKit` in `convex.json`). A day has an owner: a
visitor token or an account. The check lives in one function, and every mutation and every private query goes through it.
A signed-in person's day is kept until they delete it.

Your own calendar and mail go through Composio, which keeps the Google tokens. All it learns about you from us is a random name.
Nothing is written to a calendar before you press. We change the hour of an event, or give it a mark in brackets, `(Jo does it)` or
`(not today)`. We never delete one, never change a whole series, and never touch one that other people are in or that is
somebody else's: `byHand` says what to do about those. A thing that waits for a yes is in `waiting` until it comes. An event
that was changed in the calendar since stays as it is there. Google sends nobody a mail about any of it.
The long text of an event is never asked for, and addresses are taken out of what is.

A mail goes out once at most. When we cannot know whether it did, `mail` is `unsure`. After `failed` or `unsure` the link is there to
pass on by hand, as it is for everybody without an address. What you change yourself, outside of a plan, is never mailed.

Text it: a day of your own can be linked to one phone, over WhatsApp or iMessage, carried by Photon. You say which phone, get a
number to text and three words, and your own first text makes the link. A number alone never does. From then on that phone may
do for this one day what its owner may do on the page (`asPhone` in `convex/access.ts`), through the same functions, and nothing
for any other day.

| You text | What happens |
|---|---|
| trouble, in your own words | `shocks.tell`, then `ask.start`. The three best days come back, numbered, with a link to look at all eight |
| `1` to `8` | `ask.keep`. Then one text for each person who has to hear it, to forward as it is: their words and the link where they answer |
| `more`, `day` | the other five days, or your day as it stands |
| `stop` | unlinked, and the number is deleted |

Who says yes or no on their link is told to the phone, and after a no the new days come along. There is no undo, and asking for it says so.
A number picks from the last days that were offered. One that was sent before they came, or within four seconds after, picks
nothing and is told why. The same text delivered twice is read once. Quick texts one after the other are read as one.

The three words are for one phone, once, for 15 minutes. They are words because Photon holds back what looks like a one-time
password. The link in a text can look and never change, and is worth nothing once the phone is unlinked. A phone is unlinked by
`stop`, on the page, with its day, or after 24 hours without a text. Then the number, the chat (`texts`, and Photon's component with
the patch in `patches/`) and the link are deleted, and the borrowed number goes back: the free plan has 25 for each app.
The number is only in `phones` and in the component's tables, never in a log line, a job's arguments or a model's words.

All of it is off until `PHOTON_PROJECT_ID`, `PHOTON_API_KEY`, `PHOTON_WEBHOOK_SECRET` and `APP_ORIGIN` are set. `PHOTON_CHANNELS=whatsapp`
switches on one app only. Photon's webhook goes to `https://<deployment>.convex.site/api/photon/webhook`, for `message.received`.
To try it without an account, run `node scripts/fake-photon.ts` next to a local Convex, set the variables it prints, and text from
the phone at `http://127.0.0.1:3422`. `node scripts/text-it.ts` plays five whole conversations and checks every text.

When something breaks, Sentry hears of it if `SENTRY_DSN` (the server) and `VITE_SENTRY_DSN` (the browser, when the site is built) are
set. It gets the kind of error, the function or the sort of page, and the lines of our own code. Never the message of an error, an
address, a name or a recording. The browser also tells how long it took from asking until all eight were done.

The minutes of a day are minutes on the clock on the wall. On a day the clocks change, `days.midnight` is twelve hours before
noon, so that 3 pm is 900 on that day too.

Setting `AGENT_MODEL` switches the model on: through `AGENT_BASE_URL` and `AGENT_API_KEY` when there is a base url, else through
the Convex AI Gateway. Without it, or when the day's budget is spent, a sample trouble plays a model's run that was recorded
earlier (`convex/recordings.ts`, empty until there is a real run to record). Those levers go through the same functions, and
their `mode` says `replay`. Everything else is made by the rule planner.

A day holds 24 things and 24 people at most, so that planning it stays quick.

The browser shows the same day while you type through `hear`, `byRules` and `takeIn` of `convex/words/check.ts`. What a model makes of your words goes through the same checks. It adds what the rules left out and settles
the times they had to guess, and it cannot change what they were sure of. The words are deleted as soon as they are read.

People you keep: a phone number and an email address go to the owner's own page only, never into a plan, to a guest or to a
model. Whoever says no is asked to take over nothing else that day, and with an account they are not asked for that same
thing on another day either: the rules plan around it, and a model's lever is refused without saying why.

How a plan is made: the agent reads the day and its problems, pulls levers in its world, and is told what the checker says.
At most 4 rounds. If a problem is left, the rule planner finishes the job inside the same world and `fixedByRules` is true.
So the eight on screen always work, and the page can say how many needed help.

Letters: the first change that touches somebody holds one effect for them in that world (`ctx.effect("letter", ...)`). Its
words live in the `letters` row and are written fresh after every change. When the plan merges, the effects run: each
letter gets a link. On a sample day the people are played by the app, they answer within seconds, and the page says so.

A no is a new fact: the person is blocked for that thing, the day has a problem again, and the owner can ask for eight more.
`wrong` then says what they can't do ("Jo can't do the birthday dinner at home."). The letters after it say that one of your
plans fell through, and never whose no it was.

`days.view`, `days.here` and `ask.current` take the day as it stands in the address. One that was never a day gets the same
answer as one that is gone.

When the real day changes while plans are open (somebody answers, or you change it yourself), every open plan catches up
with `worlds.refresh`. One that no longer works goes back to the rules, so the ask can go from `ready` to `working` and back.
