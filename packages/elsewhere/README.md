# Elsewhere

Elsewhere is a [Convex component](https://docs.convex.dev/components) that gives a running app living copies of itself, called worlds. A world starts with every row your app has, copies none of them, and runs your own queries and mutations, while real users see nothing. When you like what happened in one, merge it back in a single transaction, and only then do its texts, refunds and scheduled jobs go out.

```ts
const world = await worlds.open(ctx, { name: "Plan B" }); // a copy of everything, for at most two small writes
await ctx.runMutation(api.shop.setLoad, { courier, load: 0, world }); // your own function, in the copy
await worlds.merge(ctx, world); // keep it, or worlds.discard(ctx, world)
```

It was made for letting agents loose on real data: give each one a world, compare what they did, keep one.

## Install

```sh
npm install convex-elsewhere@https://elsewhere.kelashik.in/get/elsewhere-0.1.0.tgz
```

The address is the packed component, served by [our own site](https://elsewhere.kelashik.in/docs/engine), where a whole first app is written down too. It works with pnpm, yarn and bun after `add`. npm follows, and then the name alone will do. You need a Convex app with a schema, `convex` 1.50 or later, and TypeScript 5.0 or later.

Tell Convex about it:

```ts
// convex/convex.config.ts
import { defineApp } from "convex/server";
import elsewhere from "convex-elsewhere/convex.config";

const app = defineApp();
app.use(elsewhere);
export default app;
```

Make one file that builds your functions:

```ts
// convex/elsewhere.ts
import { createElsewhere } from "convex-elsewhere";
import { components } from "./_generated/api";
import schema from "./schema";

export const { query, mutation, action, internalQuery, internalMutation, internalAction, worlds } =
  createElsewhere(components.elsewhere, schema);
```

## The one change

In every file with functions, import the builders from there:

```diff
- import { mutation, query } from "./_generated/server";
+ import { mutation, query } from "./elsewhere";
```

That is all. The handlers stay as they are. Each function now takes an optional `world`, and without one it does what it always did.

**Do this for every function that writes.** A write that goes around these builders is a write that open worlds do not know about, so they would see it happen. This looks for them, prints their lines, and exits with 1 so it can guard your build:

```sh
npx convex-elsewhere check
```

A function that was not switched over cannot do harm from inside a world: when one is called there, the whole call is undone and says so. Only an action has no undo. What it did through such a function has happened, and the error tells you.

## Example

```ts
// convex/plans.ts
import { v } from "convex/values";
import { api } from "./_generated/api";
import { mutation, query, worlds } from "./elsewhere";

export const tryIt = mutation({
  args: { courier: v.id("couriers") },
  handler: async (ctx, { courier }) => {
    const world = await worlds.open(ctx, { name: "Send Ana north" });
    await ctx.runMutation(api.shop.setLoad, { courier, load: 0, world }); // your own function, in the copy
    return world;
  },
});

export const review = query({ args: {}, handler: (ctx) => worlds.diff(ctx) }); // of the world it is asked in

export const keep = mutation({
  args: { id: v.string() },
  handler: (ctx, { id }) => worlds.merge(ctx, id), // { ok: true, changed: 1, ... } or { ok: false, clashes }
});
```

`worlds.*` are plain helpers and not public functions, so your app decides who may open, merge or discard.

On the screen, wrap any part of your app. Every hook inside shows that world, live:

```tsx
import { World, useQuery, useMutation } from "convex-elsewhere/react";

<Couriers />                          {/* reality */}
<World id={world} closed={<p>This plan is over.</p>}>
  <Couriers />                        {/* the same screen, in the copy */}
  <Review />                          {/* useQuery(api.plans.review) */}
</World>
```

When the world is merged or discarded, by anyone, everything inside keeps its last answer for a moment and then makes way for `closed`, or for nothing if you leave that out. No query throws. An old link to a closed world shows `closed` too.

## What a function finds on `ctx`

|                                             | In reality          | In a world                                                                  |
| ------------------------------------------- | ------------------- | --------------------------------------------------------------------------- |
| `ctx.db`                                    | your tables         | your tables as they were when the world opened, plus what the world changed |
| `ctx.now()`                                 | the real time       | the world's own time                                                        |
| `ctx.world`                                 | `null`              | what `worlds.get` returns: `{ id, name, kind, clock, asOf, ... }`           |
| `ctx.effect(kind, { label, payload, run })` | schedules `run` now | held, and sent once if the world merges                                     |
| `ctx.scheduler`                             | as always           | held. `worlds.advance` runs it on the world's clock                         |
| `ctx.real`                                  | your tables         | your tables as they are right now, to read only                             |

Use `ctx.now()` where you would use `Date.now()`, and `ctx.effect` for anything you cannot take back. Use `ctx.real` for what must not be old or made up: whether this person may still do this, and what is left of a budget.

## Working with worlds

- **`open(ctx, { name, kind, from, meta, clock, ttl })`** opens one. `from` opens it from another world. A `kind: "dream"` can never merge: open one from your plan, let hours pass in it, look, and throw it away. A world nobody closes is discarded after `ttl` milliseconds: a day, unless you say otherwise. `Infinity` keeps it.
- **`advance(ctx, id, { to })`** lets time pass. Due jobs run in order, each at its own moment. Call again while `done` is false.
- **`diff(ctx, id)`** says what it added, changed and removed, and what it is holding, oldest first. Check `change.table` and TypeScript knows the fields of `change.doc`.
- **`preview(ctx, id)`** says what `merge` would say. In a query it stays live while reality moves on. Like `diff`, it means the world it runs in when you leave the id out.
- **`refresh(ctx, id)`** catches up. The world now sees what it was opened from as it is today, with its own changes on top. What both sides changed keeps the world's value and stays a clash until a merge settles it. Its `ttl` starts again.
- **`merge(ctx, id, { settle, seen })`** brings it back: every row and every held effect, or nothing.
- **`discard(ctx, id)`** throws it away, with every world opened from it.
- **`get`**, **`list`** and **`setClock`** do what they say.

Worlds opened from a refreshed world do not move. They go on seeing what they saw, and can be refreshed themselves: a dream is only worth something if the ground holds still while you compare.

A clash is a field that both sides changed to different values, or a row one side changed and the other removed. Different fields of one row do not clash. Answer each clash by its key and merge again:

```ts
await worlds.merge(ctx, id, { settle: { [clash.key]: "world" } }); // or "reality", or "both" for a number
```

Numbers get more care. Ten are left, a world sells one and so does somebody in reality. Both write nine, and that looks the same, but eight are left. So a number that a function read before it changed it is a clash whenever the other side changed it too. `"both"` adds the two changes up. If your numbers are not counted, like the time of a meeting, `settle` can also be a function: `({ reality, world }) => (reality === world ? "world" : undefined)`.

Two more things a person should know before they decide. `seen` takes the clashes that were on their screen, and an answer then only counts while those two values are still the ones that clash. And `why: "already-ran"` says that the world cancelled a real job which has run in the meantime. Nothing can bring that back, so it wants an answer as well.

Rows made in a world get new ids when they merge. References to them are rewritten in every merged row and held effect, and `ids` in the result maps old to new.

Effects have a `label` for whoever decides. Scheduled jobs get theirs in one place, by the name of the function:

```ts
createElsewhere(components.elsewhere, schema, {
  labels: { "ai:chat": (args) => `Ask the AI: ${args.messageBody}` },
});
```

## How it works

**Opening writes a number.** History has numbered stretches, called epochs. A world remembers the epoch it left in, for each scope on the way up to reality. If something was kept since the last world left, a new epoch begins. If not, the two share one, so eight worlds that open together write that number once at most. Refreshing gives a world a new list. Nobody else's list changes, so nobody else notices.

**Real writes keep the past, only when someone needs it.** While a world is open, the first write to a row in each epoch saves what the row was. With no world open, a write reads one row of ours and saves nothing. [Measured](#what-it-costs), one row took 16.9 ms in plain Convex, 22.9 ms with the component and no world open, and 28.6 ms with one open. Real mutations only ever read the epoch, so they do not conflict with each other over it.

**Neighbours do not meet.** What a row was is filed by the first field of each index of its table, both where the row was and where it is now. A world that asks for `eq("day", today)` then looks only at what changed in that day, and `ctx.db.get(id)` only at that row. Whatever others do elsewhere in the table, its functions do not run again and do not conflict. There is nothing to declare: indexes that begin with whose rows they hold are enough. Any other query looks at everything that changed in the table since the fork.

**Reads mix two sorted streams.** One is your own index, read lazily. The other is the short list of rows that differ in this world, sorted in memory by the same index. So `take(10)` on a table with 10,010 rows reads twelve documents, your ten and two of ours. Order, bounds, filters and pages work as usual, and Convex's `usePaginatedQuery` keeps every row when a list grows.

**New rows get real ids.** A world inserts the row, takes its id and deletes it again in one transaction. Your schema is checked on the way, so a bad row fails in the world and not at the merge.

**Merging compares three versions** of each row the world touched: as it was at the fork, as it is now, and as the world has it. It all happens in one mutation, with the held effects scheduled in that same mutation. That is why they go out exactly once or never. A refresh does the same comparison and only moves the "as it was" along.

**Closing is an answer, not an error.** Every query on a screen runs again the moment its world closes. The hooks ask in a way that lets the server answer "closed" instead of throwing. Whoever sends a plain world id, over HTTP or from another function, still gets `WORLD_CLOSED`.

## What it costs

Measured by [`example/prove.ts`](example/prove.ts) on a local Convex with 10,010 rows in the table, on a shared 8 core server with more work than cores at the time. Times are the middle of 30 runs (5 for the refresh and the merge) and include the HTTP round trip. Compare them with each other, not with your deployment.

|                                             |    ms | documents read | documents written |
| ------------------------------------------- | ----: | -------------: | ----------------: |
| Nothing: a query that finds no rows         |   8.4 |                |                   |
| Read `take(10)` in reality                  |  10.2 |             10 |                 0 |
| Write one row, plain Convex                 |  16.9 |              1 |                 1 |
| Write one row, no world open                |  22.9 |              2 |                 1 |
| Write one row, one world open               |  28.6 |              4 |                 3 |
| Open a world on 10,010 rows                 |  23.0 |              1 |                 1 |
| Read `take(10)` in a new world              |  23.3 |             12 |                 0 |
| Write one row in a world                    |  35.6 |              6 |                 3 |
| Read `take(10)` with 100 rows changed there |  34.9 |            162 |                 0 |
| Refresh a world with 20 changed rows        |  52.4 |             45 |                 1 |
| Merge a world with 20 changed rows          | 150.4 |             90 |                62 |

Opening a world on 10 rows reads and writes the same one document, and one more of each when a new epoch begins. "Write one row in a world" was counted in a world that had already changed 100 rows. While a world is open, a real write saves the old row once, and a small note for each index with another first field, here one.

Then two people use the app at once, each in a zone of their own and with eight worlds open. While one makes 20 real changes, the eight live queries of the other run again 0 times. While one makes ten a second, 40 functions in the worlds of the other start over 0 times.

The same script makes random writes and reads in reality and in worlds inside worlds, and compares every answer with a plain copy of the data. The tests do that too, with fixed seeds.

`pnpm test` runs in memory, with `convex-test`. For a real Convex, leave `npx convex dev` running and start `pnpm prove` in another terminal.

## Reading the code

About 3,000 lines, in two halves. A component cannot see the app's tables, so [`src/component`](src/component) keeps what changed, and [`src/client`](src/client) runs in your app and mixes that with your rows.

1. [`component/schema.ts`](src/component/schema.ts): the seven tables. Most of the idea is here.
2. [`component/rows.ts`](src/component/rows.ts): how a world finds out what is different for it.
3. [`client/world.ts`](src/client/world.ts) and [`client/reality.ts`](src/client/reality.ts): the two kinds of timeline behind `ctx.db`.
4. [`client/query.ts`](src/client/query.ts): `ctx.db.query` over two sorted streams.
5. [`client/merge.ts`](src/client/merge.ts), with the comparison itself in [`three-way.ts`](src/client/three-way.ts).
6. [`example/check.ts`](example/check.ts): the random check against plain copies, which the tests and `prove` share.

## Limits

**Not in a world.** These throw `NOT_IN_A_WORLD` and say what to do instead: text search, vector search, storing and deleting files, `ctx.db.system`, and mutations or actions of other components. Queries of other components work, and see them as they are now.

**Not held.** `fetch` in an action is out of our reach. Put it in a function of its own and call that with `ctx.effect`. HTTP actions are not wrapped, but they can pass `world` to functions that are.

**Size.**

- A world can be read while up to 8,192 rows per table differ from the real ones. Rows that reality changed since the fork count too, except in queries that stay in one place as described above. So without such an index, a busy table makes old worlds slower, and every real write to it makes them read again. Worlds are meant for minutes and hours, not months.
- A merge has to fit in one Convex mutation. 1,000 rows took about a second on that server and 4,000 took 5 to 7. 5,000 were too many. All they are and were must also stay under 16 MiB. `ids` has one entry per new row and Convex returns at most 1,024 in an object, so leave it out of what your function returns if you merge more.
- While a world is open, one real mutation can change 4,000 rows. 5,000 were too many. From 200 on they are not filed by place, so every world that reads the table runs again.
- A function that queries a table in a world starts over when another one writes to that table in the same world meanwhile. Different worlds do not wait for each other.
- What became of a closed world can be asked for a week. A job once a day deletes the rows of older ones.
- Opening, refreshing or closing a world can write the epoch that real mutations read. One that is running at that very moment then starts over. If you want several worlds, open them in one mutation.
- A function that reads more than 16 rows of a table by id, without a query that found them, looks at the whole table's changes instead.

**The check reads text, not types.** It follows imports of `_generated/server` and the names they get in that file. When a function hands its whole `ctx` to other code, it cannot see what happens there, so it lists that too. It does not see functions that a library makes for you, like the ones of an auth library. If one is meant to be like this, say why above it: `// elsewhere-ignore: only its own table`. Where that is true of a whole file, say it once, on a line of its own: `// elsewhere-ignore-file: a mail is never inside a world`.

**Merging.**

- A clash is per top level field. Two changes inside one nested object clash.
- Only whole values and record keys that are ids are rewritten, not an id inside a longer string.
- Rules that span rows are yours to check. Two sides can each add the same thing without touching the same row, and what a world only read is not compared: if it took one admin away because there was a second, and reality took the second, nothing clashes. Check right after the merge, in the same mutation, and throw. That undoes the merge.
- A merged new row gets its `_creationTime` at the merge.

**Lists you page by hand.** In Convex a page remembers where it ended. A world cannot do that for you, so `usePaginatedQuery` splits its pages instead, and a subscription you write yourself has to pass `endCursor`.

**Time.** A job that cannot run in a world, because it is an action, uses something from the list above or was not switched over, waits for the merge. Jobs your app scheduled before the world opened from reality do not run in it. A job made in a world is scheduled and cancelled for real to get a proper id, so it leaves a cancelled entry in the dashboard. Each world schedules one job of its own, for its `ttl`. A test that runs every timer there is (`finishAllScheduledFunctions(vi.runAllTimers)`) therefore also lets a day pass, and discards its open worlds.

**Who may look.** A world id works like any other argument a client can send. Your own checks still run inside the world, on the world's rows. So somebody who lost their rights after it opened still has them in there, unless the check asks `ctx.real`. Pagination cursors in a world contain the index values of the last row, so do not page over an index with a secret in it.

**Where this was tried.** [The day planner](https://elsewhere.kelashik.in) runs on it in Convex's cloud, with eight worlds for every question. The measurements and the random check ran on one machine with a local Convex.

## License

MIT
