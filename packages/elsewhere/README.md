# Elsewhere

Elsewhere is a [Convex component](https://docs.convex.dev/components) that gives a running app living copies of itself, called worlds. A world starts with every row your app has, copies none of them, and runs your own queries and mutations, while real users see nothing. When you like what happened in one, merge it back in a single transaction, and only then do its texts, refunds and scheduled jobs go out.

It was made for letting agents loose on real data: give each one a world, compare what they did, keep one.

## Install

The package is not on npm yet. In this repo it is a workspace package, so an app depends on `"convex-elsewhere": "workspace:*"`. An app with another React than the rest of its workspace writes `file:` and the path instead, or the hooks and types come with the wrong one. TypeScript 5.0 or later.

```ts
// convex/convex.config.ts
import { defineApp } from "convex/server";
import elsewhere from "convex-elsewhere/convex.config";

const app = defineApp();
app.use(elsewhere);
export default app;
```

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

**Do this for every function that writes.** A write that goes around these builders is a write that open worlds do not know about, so they would see it happen. This finds the ones you forgot, with their lines, and exits with 1 so it can guard your build:

```sh
npx convex-elsewhere check
```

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

| | In reality | In a world |
|---|---|---|
| `ctx.db` | your tables | your tables as they were when the world opened, plus what the world changed |
| `ctx.now()` | the real time | the world's own time |
| `ctx.world` | `null` | what `worlds.get` returns: `{ id, name, kind, clock, asOf, ... }` |
| `ctx.effect(kind, { label, payload, run })` | schedules `run` now | held, and sent once if the world merges |
| `ctx.scheduler` | as always | held. `worlds.advance` runs it on the world's clock |

Use `ctx.now()` where you would use `Date.now()`, and `ctx.effect` for anything you cannot take back.

## Working with worlds

- **`open(ctx, { name, kind, from, meta, clock, ttl })`** opens one. `from` opens it from another world. A `kind: "dream"` can never merge: open one from your plan, let hours pass in it, look, and throw it away. A world nobody closes is discarded after `ttl` milliseconds: a day, unless you say otherwise. `Infinity` keeps it.
- **`advance(ctx, id, { to })`** lets time pass. Due jobs run in order, each at its own moment. Call again while `done` is false.
- **`diff(ctx, id)`** says what it added, changed and removed, and what it is holding, oldest first. Check `change.table` and TypeScript knows the fields of `change.doc`.
- **`preview(ctx, id)`** says what `merge` would say. In a query it stays live while reality moves on. Like `diff`, it means the world it runs in when you leave the id out.
- **`refresh(ctx, id)`** catches up. The world now sees what it was opened from as it is today, with its own changes on top. What both sides changed keeps the world's value and stays a clash until a merge settles it. Its `ttl` starts again.
- **`merge(ctx, id, { settle })`** brings it back: every row and every held effect, or nothing.
- **`discard(ctx, id)`** throws it away, with every world opened from it.
- **`get`**, **`list`** and **`setClock`** do what they say.

Worlds opened from a refreshed world do not move. They go on seeing what they saw, and can be refreshed themselves: a dream is only worth something if the ground holds still while you compare.

A clash is a field that changed on both sides, or a row one side changed and the other removed. Different fields of one row do not clash. Answer each clash by its key and merge again:

```ts
await worlds.merge(ctx, id, { settle: { [clash.key]: "world" } }); // or "reality"
```

Rows made in a world get new ids when they merge. References to them are rewritten in every merged row and held effect, and `ids` in the result maps old to new.

Effects have a `label` for whoever decides. Scheduled jobs get theirs in one place, by the name of the function:

```ts
createElsewhere(components.elsewhere, schema, { labels: { "ai:chat": (args) => `Ask the AI: ${args.messageBody}` } });
```

## How it works

**Opening writes a number.** Reality and every world count the worlds opened from them. That count is an epoch, and a world remembers the epoch it left in, for each scope on the way up to reality. Refreshing gives it a new list. Nobody else's list changes, so nobody else notices.

**Real writes keep the past, only when someone needs it.** While a world is open, the first write to a row in each epoch saves what the row was. With no world open, a write reads one small row and saves nothing. Real mutations only ever read the counter, so they do not conflict with each other over it.

**Reads mix two sorted streams.** One is your own index, read lazily. The other is the short list of rows that differ in this world, sorted in memory by the same index. So `take(10)` on a big table reads about ten rows, and order, bounds, filters and pages work as usual.

**New rows get real ids.** A world inserts the row, takes its id and deletes it again in one transaction. Your schema is checked on the way, so a bad row fails in the world and not at the merge.

**Merging compares three versions** of each row the world touched: as it was at the fork, as it is now, and as the world has it. It all happens in one mutation, with the held effects scheduled in that same mutation. That is why they go out exactly once or never. A refresh does the same comparison and only moves the "as it was" along.

**Closing is an answer, not an error.** Every query on a screen runs again the moment its world closes. The hooks ask in a way that lets the server answer "closed" instead of throwing. Whoever sends a plain world id, over HTTP or from another function, still gets `WORLD_CLOSED`.

## What it costs

Measured by [`example/prove.ts`](example/prove.ts) on a local Convex with 10,010 rows in the table, on a shared 8 core server with more work than cores at the time. Times are the middle of 30 runs (5 for the refresh and the merge) and include the HTTP round trip. Compare them with each other, not with your deployment.

| | ms | documents read | documents written |
|---|---:|---:|---:|
| Nothing: a query that finds no rows | 15.3 |  |  |
| Read `take(10)` in reality | 18.6 | 10 | 0 |
| Write one row, plain Convex | 25.0 | 1 | 1 |
| Write one row, no world open | 33.4 | 2 | 1 |
| Write one row, one world open | 39.2 | 4 | 2 |
| Open a world on 10,010 rows | 34.4 | 2 | 2 |
| Read `take(10)` in a new world | 34.4 | 12 | 0 |
| Write one row in a world | 58.4 | 105 | 3 |
| Read `take(10)` with 100 rows changed there | 39.0 | 162 | 0 |
| Refresh a world with 20 changed rows | 107.3 | 46 | 2 |
| Merge a world with 20 changed rows | 166.0 | 89 | 42 |

Opening a world on 10 rows reads and writes the same two documents. "Write one row in a world" was counted in a world that had already changed 100 rows, and a world loads its changed rows for a table once per function call.

The same script makes random writes and reads in reality and in worlds inside worlds, and compares every answer with a plain copy of the data. The tests do that too, with fixed seeds.

```sh
pnpm test            # with convex-test
npx convex dev       # then, in another terminal, on a real Convex:
pnpm prove
```

## Limits

**Not in a world.** These throw `NOT_IN_A_WORLD` and say what to do instead: text search, vector search, storing and deleting files, `ctx.db.system`, and mutations or actions of other components. Queries of other components work, and see them as they are now.

**Not held.** `fetch` in an action is out of our reach. Put it in a function of its own and call that with `ctx.effect`. HTTP actions are not wrapped, but they can pass `world` to functions that are.

**Size.**
- A world can be read while up to 8,192 rows per table differ from the real ones. Rows that reality changed since the fork count too, so a busy table makes old worlds slower. Worlds are meant for minutes and hours, not months.
- A merge has to fit in one Convex mutation. 1,000 new rows took 4.6 seconds on that server in a quieter hour, and 4,000 were too many. `ids` has one entry per new row and Convex returns at most 1,024 in an object, so leave it out of what your function returns if you merge more.
- A changed row is stored next to what it was before, so rows close to half of Convex's 1 MB limit cannot be changed in a world.
- Two functions that write to the same table of the same world at once take turns, as Convex retries one of them. Different worlds do not wait for each other.

**The check reads text, not types.** It follows imports of `_generated/server` and the names they get in that file. When a function hands its whole `ctx` to other code, it cannot see what happens there, so it lists that too. If one is meant to be like this, say why above it: `// elsewhere-ignore: only its own table`.

**Merging.**
- A clash is per top level field. Two changes inside one nested object clash.
- Only whole values and record keys that are ids are rewritten, not an id inside a longer string.
- Rules that span rows are yours to check. Two sides can each add the same thing without touching the same row.
- A merged new row gets its `_creationTime` at the merge.

**Time.** Jobs your app scheduled before the world opened from reality do not run in it. A job made in a world is scheduled and cancelled for real to get a proper id, so it leaves a cancelled entry in the dashboard. Each world schedules one job of its own, for its `ttl`. A test that runs every timer there is (`finishAllScheduledFunctions(vi.runAllTimers)`) therefore also lets a day pass, and discards its open worlds.

**Who may look.** A world id works like any other argument a client can send. Your own checks still run inside the world, on the world's rows. Pagination cursors in a world contain the index values of the last row, so do not page over an index with a secret in it.

**Not tried yet.** All of this was run on a local Convex, not on a cloud deployment.

## License

MIT
