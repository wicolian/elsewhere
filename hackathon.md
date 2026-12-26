# Hackathon log

- **Project:** Elsewhere
- **Event:** Build Break
- **What it does:** When one thing breaks your day, eight planners each mend the whole day in a live copy of the database, and only the copy you keep becomes real. Until then nobody hears a word.
- **Live app:** https://elsewhere.kelashik.in
- **Repo:** https://github.com/wicolian/elsewhere
- **Frontend:** Convex static hosting
- **Convex deployment:** https://mellow-iguana-961.convex.cloud
- **Components:** convex-elsewhere (ours, written for this event), @convex-dev/rate-limiter, @photon-ai/convex, @convex-dev/static-hosting
- **Partner stack:** convex, workos, composio, mastra, assemblyai, hedra
- **Convex features:** schema, indexes, queries, mutations, actions, internal functions, realtime queries, scheduled functions, HTTP actions, crons, static hosting, the AI gateway, a component of our own
- **Auth:** WorkOS
- **AI models:** openai/gpt-6-luna, through Convex's AI gateway; deepseek-v4.1-flash-1017-fast and hedra-avatar, at Hedra
- **Started:** 2026-12-25T15:05:24Z
- **Last updated:** 2026-12-26T08:45:00Z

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
- **It works for others.** Three open source Convex apps that we did not write run on it: AI Town, a Slack clone and OpenClaw
  Mission Control, and Convex's own Tour Chat demo with one import changed (`examples`).

## What we built on it

- **Your day fell apart** (`/demo`): eight planners mend the same day at the same time, each in a world of its own
  (`apps/day/convex/agents/copies.ts`, `apps/day/convex/agents/planner.ts`, `apps/day/convex/crew.ts`). You watch all eight
  live, walk into one, change it, tell all eight something, and keep one. Then the messages go, and people answer from a link.
  A no breaks the day again, and the eight go to work on what is left.
- **The planners are people you meet.** Each of the eight is a toy with a face, a voice and one belief: "A promise is a
  promise", "Shh. The fewer people hear about this, the better." Tap one and it says so on film, then reads you its plan
  (`apps/day/src/pages/day/Crew.tsx`, `apps/day/public/crew`). The school calls you, Dad says no out loud, and on a day of
  your own a toy can ask a person for you, by video, in the words of your message (`apps/day/convex/agents/film.ts`).
- **Talk to a planner.** Open a plan and say "can the dentist be at three?". It tries that on its own copy, keeps it only when
  the day still works, and answers out loud in its own voice, while its face talks (`apps/day/convex/talk`). When it can't, it offers two ways that
  work. One tap undoes it.
- **A calendar that mends itself** (`/connect/calendar`): your Google Calendar stays in step with your day. When two things
  collide, the fixes are worked out before you ask. Writing back happens only when you say so (`apps/day/convex/google`).
- **A whole team in one town** (`/team`): see where everybody is, and let one plan move several days at once
  (`apps/day/convex/team`).
- **The dry run** (`/dry-run`): three agents do a risky job in three copies of a made-up shop, with orders still coming in.
  You see what each would have deleted, mailed and refunded before any of it is real (`apps/day/convex/shop`). Your own AI can
  do the job too: the page gives it a link, and it works over MCP in a copy of its own (`apps/day/convex/shop/guest.ts`).

**Code decides what works, not the model.** `packages/day-rules` knows who is where, who may look after a child and how long
the way takes. Before each turn it lists what can be done, and after each turn it says what is still broken. In our test, all
eight plans worked on 927 of the 928 made-up days that can be saved, and 72 more were proven impossible. The rules alone
did that. How we measured is at https://elsewhere.kelashik.in/docs/numbers.

## Partner evidence

- **Convex:** the whole backend, the site itself, the AI gateway, and our own component (`packages/elsewhere/src`, `apps/day/convex/agents/copies.ts`, `apps/day/convex/ask.ts`, `apps/day/convex/convex.config.ts`)
- **WorkOS:** sign-in with AuthKit, checked by Convex. Nobody needs it to try the site; with it your days are kept (`apps/day/convex/auth.config.ts`)
- **Composio:** your own Google Calendar comes in, and the new day goes back out (`apps/day/convex/google/composio.ts`, `apps/day/convex/google/sync.ts`)
- **Mastra:** each of the eight is a Mastra agent with eleven tools, and every tool works inside that agent's copy (`apps/day/convex/agents/planner.ts`). The agents of the dry run and the one that reads a typed day are Mastra agents too (`apps/day/convex/shop/think.ts`, `apps/day/convex/words/careful.ts`)
- **AssemblyAI:** say your day out loud, or talk to a planner about its plan, streamed from the browser with a token that lasts a minute (`apps/day/convex/voice.ts`)
- **Hedra:** the characters are the product. All eight planners, the school that calls and the people who answer are toys that talk, 33 films made with Hedra, with lips and voice together, also for the plan the best one tells you (`apps/day/public/pitch`, `apps/day/public/crew`, `apps/day/public/talk`, `apps/day/src/pages/day/Crew.tsx`). On your own day Hedra makes a new film on the spot: a toy reads your message out loud (`apps/day/convex/agents/film.ts`). If a film fails, the voice still plays, and the words are always there. Two of the eight planners also think with a model at Hedra (`apps/day/convex/agents/hedra.ts`)

All of these run on the live site. The voices of the planners are by ElevenLabs (`apps/day/convex/talk/speak.ts`). The code can also take your day as a text message with Photon (`apps/day/convex/phone/photon.ts`)
and send errors to Sentry (`apps/day/convex/report.ts`). We don't count those two: no real phone has
tried the first yet, and the second has no key.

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

### 2026-12-26 - 5e26c44

The toys got voices and faces with Hedra: the call from the school, Dad's no, and a film made on the spot for your own
message. Your own AI can take part in the dry run over MCP. Three open source apps that we did not write now run on the engine.
WorkOS sign-in and Google Calendar went live. A calendar can stay in step with your day and has the fixes ready when two things
collide, and a team can share one town. The best plan now shows about two seconds after all eight are done, where it took
up to fourteen. And you can talk to each planner: it changes its plan and answers in its own voice. Convex features: HTTP actions, crons, scheduled functions, actions, realtime queries
(`apps/day/convex/agents/film.ts`, `apps/day/convex/shop/guest.ts`, `apps/day/convex/google/sync.ts`, `apps/day/convex/team`,
`apps/day/convex/compare.ts`, `apps/day/convex/talk`, `examples`).

### 2026-12-26 - 88cda98

The eight became characters: a face, a voice and a belief each, on film with Hedra. Answer the school's call, and the
best one tells you its plan by itself. Then talk to it. A row now says what a plan costs next to our pick, and rows that say the same are one.
You can say several things that went wrong at once, and what no plan can solve is named instead of forgotten. The dry run
shows first what an agent did that nobody asked for, and keeps it out unless you tick it. Convex features: realtime queries,
actions, file storage (`apps/day/src/pages/day/Crew.tsx`, `apps/day/convex/talk/plain.ts`, `apps/day/convex/words/check.ts`,
`packages/day-rules/src/unsolved.ts`, `apps/day/convex/shop/runs.ts`).
