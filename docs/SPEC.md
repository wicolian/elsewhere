# Elsewhere

**Let AI loose on your live app. Nothing is real until you say so.**

Elsewhere is a Convex component. It gives a running Convex app living copies of itself, called worlds. A world starts
with every row the app has, copies none of them, and runs the app's own queries and mutations. Change anything inside
it. Real users see nothing. Then compare worlds, keep one, and merge only its decisions back in one transaction.

The showcase is Halfmoon Market: a floating night market with stalls, riders, orders and a storm. Ask "What if…" and
eight agents each take a copy of the running city, live tonight several times, and bring back a plan. You pick one and
the real city follows it.

## The four ideas

1. **A world costs nothing to open.** Opening one stores a number. Reads mix the real rows (as they were at the fork)
   with the world's own rows. Writes stay in the world.
2. **Merge the decision, not the dream.** An agent acts in a *decision* world. To see what its plan does, it opens a
   *dream*: a child of the decision, fast-forwarded three hours. The dream is thrown away. Only the decision merges.
3. **The outside world waits.** Texts, refunds and scheduled jobs made inside a world are held. They go out once, when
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
| `packages/market-sim` | the city: map, rules, pure simulator. No Convex, no DOM, no `Date.now()`, no `Math.random()` | city |
| `apps/market/convex` | the showcase backend: real tables, mutations, agents | city |
| `apps/market/src` | the showcase screens | screens |

Edit only the folder you own. If a contract below must change, change this file in the same edit and say so in your report.
Work with pnpm, TypeScript strict, ESM. No `any` in public types. Never commit secrets.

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
  createElsewhere(components.elsewhere, schema);
```

Then an app changes one import per file: `./_generated/server` becomes `./elsewhere`. Its functions now accept a hidden
optional `world` argument and work in any world. With no `world` they behave exactly as before. A function that declares
an argument of its own called `world` is about worlds: it runs in reality and gets the id like any other value.

### Inside a wrapped function

- `ctx.db`: same types as Convex's own reader and writer. In a world, `get`, `query().withIndex/order/filter/collect/take/
  first/unique/paginate/for await`, `insert`, `patch`, `replace`, `delete`, `normalizeId` all work.
- `ctx.now(): number`
- `ctx.world: { id, name, kind, clock } | null`
- `ctx.effect(kind, { label, payload, run })`: `run` is a function reference (action or mutation). Reality: scheduled at
  once. World: held. `label` is a sentence a person can read, because the merge screen shows it.
- `ctx.scheduler.runAfter / runAt / cancel`: Reality: unchanged. World: kept in the world and run on the world's clock by
  `worlds.advance` (wrapped mutations), or held as an effect (actions).
- `ctx.runQuery / runMutation / runAction` pass the world along to every function of the app. In a world, a mutation or
  action of another component throws, because it would act for real. Its queries work and see it as it is now.
- `ctx.storage`, vector search, text search and `ctx.db.system` inside a world throw `ElsewhereError` with code
  `NOT_IN_A_WORLD` and a sentence saying what to do instead. The other codes are `WORLD_NOT_FOUND`, `WORLD_CLOSED`,
  `DREAMS_DO_NOT_MERGE` and `UNKNOWN_TABLE`. `error.data.code` reaches the browser.

### `worlds` (used inside the app's own functions, so the app decides who may call it)

```ts
worlds.open(ctx, { name, kind?: "decision" | "dream", from?: WorldId, meta?, clock? }): Promise<WorldId>
worlds.get(ctx, id): Promise<World | null>
worlds.list(ctx, { parent?, state?, limit? }): Promise<World[]>
worlds.diff(ctx, id): Promise<{ changes: Change[]; effects: HeldEffect[]; counts: { added, changed, removed, held } }>
worlds.preview(ctx, id): Promise<{ clashes: Clash[] }>              // what merge would say right now, live in a query
worlds.merge(ctx, id, { settle?: Record<ClashKey, "reality" | "world"> }): Promise<
  | { ok: true; added; changed; removed; sent; ids: Record<string, string> }
  | { ok: false; clashes: Clash[] }>
worlds.discard(ctx, id): Promise<void>                              // also discards children; cleans up in batches
worlds.advance(ctx, id, { to: number }): Promise<{ ran: number; done: boolean }>   // runs due held jobs in clock order
worlds.setClock(ctx, id, ms): Promise<void>

type Change  = { table; id; op: "added" | "changed" | "removed"; fields: Record<string, { from: Value; to: Value }>; doc: Value }
type Clash   = { key: ClashKey; table; id; field: string | null; base: Value; reality: Value; world: Value; why: "both-changed" | "removed-in-reality" | "removed-in-world" }
type HeldEffect = { id; kind; label; payload: Value; at: number }
type World   = { id; name; kind; parent: WorldId | null; state: "open" | "merged" | "discarded"; openedAt; clock; meta }
```

Merge is one transaction: every row and every held effect, or nothing. Merging a dream throws `DREAMS_DO_NOT_MERGE`.
A decision merges only into what it was opened from. `clashes` holds only what `settle` does not answer yet. `ids` maps the
id each new row and each job had in the world to the one it has now. `worlds.open` called inside a world opens from it.

### How it works

- Component tables: `reality { epoch, open }`, `worlds { name, kind, state, parent, forkSeq, openedAt, clock, meta, epoch,
  open }`, `history { scope, table, docId, seq, before }`, `overlay { world, table, docId, doc, base }`, and one table for
  everything held, `held { world, kind, label, payload, run, at, ticket, due, inherited }`. The component cannot see the
  app's tables; the client half runs in the app and does the mixing.
- Every scope counts the worlds opened from it. That count is its epoch, and `forkSeq` is the parent's epoch at the fork.
  History keeps a row once per epoch. So real mutations only read the counter and never conflict with each other over it.
- `scope` is `"reality"` or a world id, so a world can be opened from a world. A child sees its parent as of the fork,
  and reality as of the parent's fork.
- Copy on write: a real write saves the old row to `history` only while some world is open. When no world is open, a real
  mutation pays one small read. When the last world closes, history is cleared in batches.
- A world read merges two sorted streams: the real index (lazy) and the world's changed rows (sorted in memory). `take(10)`
  on a table of 100,000 rows must not read 100,000 rows.
- A job waiting in a world is also waiting in the worlds opened from it, so a dream runs what its decision scheduled.
- New rows in a world get real-format ids (insert then delete in the same transaction), so `v.id()` passes. Merge inserts
  them for real and rewrites every reference.
- One world load per table per function call, then cached.

### React (`convex-elsewhere/react`)

`<World id={worldId | null}>` plus `useQuery`, `usePaginatedQuery`, `useMutation`, `useAction` that pass the nearest world.
Any screen of the app, unchanged, shows any world.

---

## Contract 2: the city (`packages/market-sim`)

`src/map.ts` is done and shared: ASCII tiles, isles, bridges, ferries, homes, stalls, doors. Do not change tile positions.
All times below are **market minutes** (a number, 0 is 6:00 pm). In reality 1 real second is half a market minute
(`MIN_PER_REAL_MS = 0.0005`). An evening is 300 minutes, 6 pm to 11 pm.

```ts
// src/types.ts: rows, as stored (each also has `city`)
type Rider = { key: string; name: string; cell: number; base: IsleId; hired: boolean; shiftEnds: number;
               leg: Leg | null; carrying: string[] /* order keys */ };
type Leg   = { stops: { cell: number; at: number }[] /* corner points with times */; why: "pickup" | "deliver" | "move" };
type Order = { key; stall: string; home: string; dish: string; price: number; tip: number; placedAt; promisedAt; readyAt;
               state: "cooking" | "ready" | "onway" | "done" | "lost"; rider: string | null; doneAt: number | null;
               customer: string; visitor: boolean };
type Stall = { key; plot: string; name: string; dish: string; price: number; cookMin: number; open: boolean; popup: boolean };
type Link  = { key: LinkId; open: boolean; hiredUntil: number | null };
type Rules = { batch: 1|2|3|4; pick: "oldest" | "nearest" | "hot"; fee: Record<IsleId, number>; promise: Record<IsleId, number>;
               pausedUntil: Record<IsleId, number>; patience: Record<IsleId, number> /* grace earned by telling people */ };
type City  = { minute: number; cash: number; storm: Storm | null; seed: number;
               tally: { onTime; late; lost; angry; busy; shift } /* running totals: load only live orders into run() */ };

// src/run.ts: pure and deterministic. The same code runs in reality, in dreams and in a sandbox.
run(state: CityState, opts: { until: number; seed: number; storyline: Storyline; trace?: boolean }):
  { state: CityState; trace: Trace | null; stats: Stats }
type Trace = { legs: [riderIdx, cell, minute, cell, minute, ...][]; marks: [minute, kind, cell][]; curve: Stats[] /* every 5 min */ };
type Stats = { minute; done; onTime; late; lost; waiting; cash; angry; load /* percent of paid rider time spent working */ };
changedRows(before, after)   // the rows to write: run() and levers return the same object for a row they did not change
LEVERS, LEVER_TOOLS (JSON Schema tools), pullLever(state, name, args): { state, says, effects }   // throws LeverError with a sentence
onTimePct(stats): number   // the one way to turn Stats into a percent
breakBridge(state): CityState   // for storms.breakBridge
```

Path finding uses cached distance fields per destination and per set of open links. A 180 minute dream from a busy
evening must finish in under 250 ms in Node and well inside Convex's 1 second limit.

A lever never writes the city row, so keeping a plan cannot clash with the clock or the cash. Hires are charged by the minute
inside `run()`, and an order a lever cancels is stored as `lost` with `doneAt: null` until the next `run()` books the refund.
So load every order that is cooking, ready, on the way, or lost with no `doneAt`. Finished ones are not needed.

Levers. Each is an ordinary app mutation, and each is what the agents get as a tool. They have real costs so no lever is
free, and different mixes win on different goals: hire a ferry, call in extra riders, move riders to an isle, batching,
pick rule, delivery fee per isle, promise time per isle, pause new orders for an isle, cancel and refund orders (refund
is a held effect), text customers of an isle (held effect, earns patience), open a pop-up kitchen on an isle.

Storyline: a calm start, the dinner peak at 8 pm, a storm that breaks the Long Bridge (`b`), which feeds Kilnhill, the
biggest home isle. Without action the evening goes clearly wrong. With a good plan it goes mostly right. Never perfect.

## Contract 3: the showcase backend (`apps/market/convex`)

Every table has `city: v.id("cities")` and an index starting with it. A visitor gets their own city; its link can be shared
and everyone on it sees the same one.

`visitor` is a random token the browser makes and keeps. Every mutation wants it, and no query ever returns it. The city's
own functions (`cities`, `levers`, `storms`) also take the engine's hidden `world`. A world only answers for the city it
is a copy of.

| Function | Kind | What |
|---|---|---|
| `cities.start({ visitor, fresh? })` | mutation | make a city, or come back to the one whose evening is still going. Returns its id. It opens at minute 104, with those hours already simulated |
| `cities.view({ city, visitor? })` | query (world-aware) | everything the map and the numbers need. `owner` says if `visitor` started it. Leave `visitor` out and everyone shares one cached answer |
| `cities.mine({ city, visitor })` | query | the same `owner` on its own: a yes or no instead of 50 KB |
| `cities.here({ city, visitor })` | mutation | presence, every 20 s. Returns the server's time. With nobody watching the evening pauses within 60 s. Up to 60 market minutes are caught up on return, after a longer absence it goes on where it stopped |
| `orders.place({ city, visitor, stall, home })` | mutation | a visitor's own order, in any city they can see. Pretend money |
| `storms.breakBridge({ city, visitor })` | mutation | the owner may trigger it early |
| `levers.*({ city, visitor, ... })` | mutation (world-aware) | every lever of the simulator, `hireFerry` to `openPopup`. The agents' tools are these same functions |
| `ask.start({ city, visitor, question })` | mutation | opens 8 decision worlds and starts 8 agents. Returns the ask id. Replaces an ask that is still open |
| `ask.view({ ask })` | query | `mode`, `note` (what was understood, and what was not), `baseline` and `nothing` (how the evening goes if nobody does anything, and its curve). Per agent: name, index, world, state, last action in words, dreams lived, best stats, plan, trace, rank. An agent's `world` can change while it works |
| `ask.latest({ city })` | query | the id of the newest ask, for whoever opens a shared link |
| `ask.trace({ trace })` | query | one recorded evening, for replay |
| `ask.review({ world })` | query | the diff in plain sentences, the held effects, live clashes |
| `ask.keep({ world, visitor, settle? })` | mutation | merge. Discards the other seven. Stores the prediction. On a clash it changes nothing and returns `ok: false` with the clashes |
| `ask.stop({ ask, visitor })` | mutation | throw all eight away |
| `ask.track({ ask })` | query | prediction against what then really happened. Null until a plan is kept |

The rules live in two kinds of row, `isles` (one per isle) and `dispatch`, so two people changing two isles never clash.
What a merge cannot know row by row is put right in the same transaction: riders called in twice get their own numbers, a
kitchen opened twice is one kitchen, and an order the city keeps also keeps its rider.

A dream pulls its levers for real, in a child world. The three hours after that are lived in a query over that world and
stay in memory: nobody can read the rows of a world that is about to close, and writing them cost most of the traffic.
What is kept is one packed recording and its numbers. Plans are ranked by dinners fed, coins, and angry or lost customers,
never by the on time percent alone, which a plan could win by feeding fewer people.

Agents: each gets a different temperament (first: keep every promise, protect the money, look after riders, think local,
be honest with customers, be bold, do little, copy what works). An agent loop is: look at the world, pull levers in its
decision world, open a dream, run it, read the result, discard the dream, adjust, up to 5 dreams. The model sits behind
`AGENT_BASE_URL`, `AGENT_API_KEY`, `AGENT_MODEL`. With no key, a scripted search over the same tools runs instead, and
`ask.view` returns `mode: "scripted"` so the screen can say so. Never present scripted agents as AI.

Limits, from the first version: asks per visitor per hour, asks per day overall, model spend per day, cities alive at
once, all in one `limits.ts`. An ask sets aside the model money for all eight agents at once and they give back what is
left, so they never wait for each other. Convex free plan allows 1 GB of database traffic a month, so measure bytes per
session: `node scripts/story.ts --after 300` plays one and adds them up.

## Honesty

Pretend orders, pretend money and pretend customers are labelled once, plainly. Numbers on screen come from the data. If a
partner's service is not really used, it is not named.
