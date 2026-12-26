# Hackathon log

- **Project:** Elsewhere
- **Event:** Build Break
- **What it does:** When one thing breaks your day, eight planners each mend the whole day in a live copy of the database, and only the copy you keep becomes real. Until then nobody hears a word.
- **Live app:** https://elsewhere.kelashik.in
- **Repo:** https://github.com/wicolian/elsewhere
- **Frontend:** Convex static hosting
- **Convex deployment:** https://mellow-iguana-961.convex.cloud
- **Components:** convex-elsewhere (ours, written for this event), @convex-dev/rate-limiter, @photon-ai/convex, @convex-dev/static-hosting
- **Partner stack:** convex, mastra, assemblyai
- **Convex features:** schema, indexes, queries, mutations, actions, internal functions, realtime queries, scheduled functions, HTTP actions, crons, static hosting, the AI gateway, a component of our own
- **AI models:** openai/gpt-6-luna, through Convex's AI gateway
- **Started:** 2026-12-25T15:05:24Z
- **Last updated:** 2026-12-26T00:35:30Z

## The part to look at first: live copies of a running database

An AI agent has good ideas and is careless with real things. So before the day planner we built a Convex component that gives
a running app live copies of itself. We call a copy a world.

```ts
const world = await worlds.open(ctx, { name: "Plan B" }); // everything the app has, for at most two small writes
await ctx.runMutation(api.shop.setLoad, { courier, load: 0, world }); // your own function, in the copy
await worlds.merge(ctx, world); // keep it, in one transaction
```

- **No row is copied.** A world remembers when it began and what it changed. A read joins the rows of the real table with
  those, in the order of the index, and puts back what reality changed since (`packages/elsewhere/src/client/query.ts`,
  `packages/elsewhere/src/client/timeline.ts`).
- **The app's own functions run in it.** One import changes, and queries, mutations, actions, files, text search and vector
  search work in a world (`packages/elsewhere/src/client/builders.ts`, `apps/day/convex/elsewhere.ts`).
- **It is live.** A screen that shows a world updates like any other screen on Convex.
- **Nothing gets out.** Messages and scheduled jobs wait in the world, and go when it is merged
  (`packages/elsewhere/src/component/held.ts`).
- **A merge is one transaction** that compares three ways, row by row and field by field. What both sides changed is a
  question for a person, and nothing is written before the answer (`packages/elsewhere/src/client/merge.ts`,
  `packages/elsewhere/src/client/three-way.ts`).
- **It works for others.** Convex's own Tour Chat demo runs on it with one import changed (`examples/convex-tour-chat`).

## What we built on it

- **Your day fell apart** (`/demo`): eight planners mend the same day at the same time, each in a world of its own
  (`apps/day/convex/agents/copies.ts`, `apps/day/convex/agents/planner.ts`, `apps/day/convex/crew.ts`). You watch all eight
  live, walk into one, change it, tell all eight something, and keep one. Then the messages go, and people answer from a link.
  A no breaks the day again, and the eight go to work on what is left.
- **The dry run** (`/dry-run`): three agents do a risky job in three copies of a made-up shop, with orders still coming in.
  You see what each would have deleted, mailed and refunded before any of it is real (`apps/day/convex/shop`).

**Code decides what works, not the model.** `packages/day-rules` knows who is where, who may look after a child and how long
the way takes. Before each turn it lists what can be done, and after each turn it says what is still broken. In our test, all
eight plans worked on 927 of the 928 made-up days that can be saved, and 72 more were proven impossible. That test used the
rules alone. What we measured, and how, is at https://elsewhere.kelashik.in/docs/numbers.

## Partner evidence

- **Convex:** the whole backend, the site itself, the AI gateway, and our own component (`packages/elsewhere/src`, `apps/day/convex/agents/copies.ts`, `apps/day/convex/ask.ts`, `apps/day/convex/convex.config.ts`)
- **Mastra:** each of the eight is a Mastra agent with eleven tools, and every tool works inside that agent's copy (`apps/day/convex/agents/planner.ts`). The three agents of the dry run are Mastra agents too (`apps/day/convex/shop/think.ts`), and so is the one that reads a typed day (`apps/day/convex/words/careful.ts`)
- **AssemblyAI:** say your day out loud, streamed from the browser with a token that lasts a minute (`apps/day/convex/voice.ts`)

These three run on the live site. The code also has sign-in with WorkOS (`apps/day/convex/auth.config.ts`), texting your day
with Photon (`apps/day/convex/phone/photon.ts`), your calendar and mail through Composio (`apps/day/convex/google`), and error
reports to Sentry (`apps/day/convex/report.ts`). Those were rehearsed against stand-ins and are off on the live site, because
they have no keys there or wait for sign-in. The page only shows what is switched on.

## Log

### 2026-12-25 - 64ab6f2
Built the engine first: a Convex component that gives a running app live copies of itself, called worlds. A world
opens with at most two small writes and copies no rows. Your own functions run in it unchanged, what it wants to send is held
back, and one transaction merges it. A script proves the claims against a real local Convex, and Convex's Tour Chat
demo runs on it with one import changed. The first story around it was a pretend market. It was thrown away for a
problem people really have: a day that falls apart. Convex features: components, schema, indexes, mutations, scheduled
functions (`packages/elsewhere/src`, `examples/convex-tour-chat`).

### 2026-12-25 - ff8a7aa
The day planner. Rules decide what works: who is where, who may look after a child, how long the way takes. Eight Mastra
agents each mend the day in a world of their own, side by side in one action, and the screen fills in while they work.
Keeping a plan merges its world, checks the day again and lets the messages go. People answer from a link without an
account, and a no breaks the day again. WorkOS sign-in, speech with AssemblyAI, and a town drawn with three.js from the
day itself. Convex features: realtime queries, actions, crons, scheduled functions, custom JWT auth
(`apps/day/convex/ask.ts`, `apps/day/convex/crew.ts`, `apps/day/convex/letters.ts`, `packages/day-rules/src`).

### 2026-12-25 - 38d608b
Type or say your own day and watch the town being built, with the same reader in the browser and on the server. Twelve
pages of docs with samples that compile. The site is live, served by Convex next to its backend. Your own Google Calendar
comes in, the new day goes back when you say so, and your own Gmail can send the messages, all through Composio and
rehearsed against a stand-in. The engine got a second look: a write by one visitor no longer makes the copies of another
run again. Convex features: static hosting, internal
functions (`apps/day/convex/google/calendar.ts`, `apps/day/convex/google/mail.ts`, `apps/day/src/docs`, `packages/elsewhere/src/component`).

### 2026-12-26 - ecb4423
The engine lost its limits: text and vector search, files, other components and HTTP actions now work in a world, and a bigger
merge fits. A second thing to do with it: the dry run, where three agents work on a live shop in copies. A new face, with the
day as a toy town, so the eight plans can be compared without reading them. After somebody says no, a second round starts by
itself with what is left. One field tells all eight something, such as "not Dad, and home by 5": it is kept as a wish, every
plan is checked against it, and what no plan can do is said once. A plan has to do what its name says. When a model leaves a
copy broken beyond repair, the rules start again from the day as it broke. Convex features: components, scheduled functions,
realtime queries, actions, the AI gateway (`packages/elsewhere/src/client`, `apps/day/convex/shop`, `apps/day/convex/crew.ts`,
`apps/day/convex/words/read.ts`, `packages/day-rules/src/wishes`).
