# Hackathon log

- **Project:** Elsewhere
- **Event:** Build Break
- **What it does:** Show people a change to your plans instead of asking about it. It is a live copy of the database until everybody says yes. When a whole day breaks, eight planners each mend it in a copy of their own, and you keep one.
- **Live app:** https://elsewhere.kelashik.in
- **Repo:** https://github.com/wicolian/elsewhere
- **Film:** https://youtu.be/QK6-AczsRRk
- **Frontend:** Convex static hosting
- **Convex deployment:** https://mellow-iguana-961.convex.cloud
- **Components:** convex-elsewhere (ours, written for this event), @convex-dev/rate-limiter, @photon-ai/convex, @convex-dev/static-hosting
- **Partner stack:** convex, workos, composio, mastra, assemblyai, hedra, photon
- **Convex features:** schema, indexes, queries, mutations, actions, internal functions, realtime queries, scheduled functions, HTTP actions, crons, static hosting, the AI gateway, a component of our own
- **Auth:** WorkOS
- **AI models:** openai/gpt-6-luna, through Convex's AI gateway; deepseek-v4.1-flash-1017-fast and hedra-avatar, at Hedra
- **Started:** 2026-12-25T15:05:24Z
- **Last updated:** 2026-12-26T18:12:00Z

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
- **It works for others.** We put it into three open source Convex apps we did not write: AI Town, a Slack clone and OpenClaw
  Mission Control, and Convex's own Tour Chat demo with one import changed (`examples`).

## What we built on it

- **Don't ask. Show them** (`/`, the front page): drag dinner to Sunday, and Dad sees it move in his own weekend, where he has
  choir. He says so with his face and voice, and puts it at five. That is one world with two people in it. One transaction makes
  it real. Or lend his side to a second phone (`apps/day/convex/weekend`, `apps/day/src/pages/weekend`).
- **Or just talk to Dad.** Say "You can sing for us!" and he gives up choir, out loud, and moves dinner himself. He is an agent
  in the same copy, and rules check each move: never his choir without a reason from you, never a word he does not keep
  (`apps/day/convex/weekend/chat.ts`, `apps/day/convex/weekend/mouth.ts`).
- **Now a whole day falls apart** (`/demo`): eight planners mend the same day at the same time, each in a world of its own
  (`apps/day/convex/agents/copies.ts`, `apps/day/convex/agents/planner.ts`, `apps/day/convex/crew.ts`). Walk
  into one, keep it, and each person is shown their own day with only their part in colour. A no sets the eight to work again.
- **The planners are people you meet.** Each of the eight is a toy with a face, a voice and a temper: a
  station master who keeps every promise, a coach who guards the big pitch. Two who disagree answer each other on film, and you say who is right
  (`apps/day/convex/talk/cast.ts`, `apps/day/src/pages/day/Versus.tsx`). On a day of your own a toy can ask a person
  for you, by video, in the words of your message.
- **Talk to a planner.** Open a plan and say "can the dentist be at three?". It tries that on its own copy, keeps it only when
  the day still works, and answers out loud (`apps/day/convex/talk`). When it can't, it offers two ways that work.
- **A calendar that mends itself** (`/connect/calendar`): your Google Calendar stays in step with your day. When two things
  collide, the fixes are worked out before you ask. Writing back happens only when you say so (`apps/day/convex/google`).
- **A whole team in one town** (`/team`): see where everybody is, and let one plan move several days at once
  (`apps/day/convex/team`).
- **The dry run** (`/dry-run`): three agents do a risky job in three copies of a made-up shop, with orders still coming in.
  You see what each would have deleted, mailed and refunded before any of it is real (`apps/day/convex/shop`). Your own AI can
  do the job too: the page gives it a link, and it works over MCP in a copy of its own (`apps/day/convex/shop/guest.ts`).

**Code decides what works, not the model.** `packages/day-rules` knows who is where, who may look after a child and how long
the way takes. Before each turn it lists what can be done, and after each turn it says what is still broken. In our test on
1,000 new days, all eight plans worked on every day that can be saved: 935, and 65 were proven impossible. How we measured is at https://elsewhere.kelashik.in/docs/numbers.

## Partner evidence

- **Convex:** the whole backend, the site itself, the AI gateway, and our own component (`packages/elsewhere/src`, `apps/day/convex/agents/copies.ts`, `apps/day/convex/ask.ts`, `apps/day/convex/convex.config.ts`)
- **WorkOS:** sign-in with AuthKit, checked by Convex. Nobody needs it to try the site; with it your days are kept (`apps/day/convex/auth.config.ts`)
- **Composio:** your own Google Calendar comes in, and the new day goes back out (`apps/day/convex/google/composio.ts`, `apps/day/convex/google/sync.ts`)
- **Mastra:** each of the eight is a Mastra agent with eleven tools, and every tool works inside that agent's copy (`apps/day/convex/agents/planner.ts`). So are Dad (`apps/day/convex/weekend/mouth.ts`), the dry run and the reader of a typed day (`apps/day/convex/shop/think.ts`, `apps/day/convex/words/careful.ts`)
- **AssemblyAI:** say your day out loud, or talk to Dad or a planner, streamed from the browser with a token that lasts a minute (`apps/day/convex/voice.ts`)
- **Hedra:** the characters are the product. Dad, the eight planners and the school that calls are toys that talk, 71 films made with Hedra, lips and voice together (`apps/day/public/pitch`, `apps/day/public/crew`, `apps/day/public/talk`, `apps/day/src/pages/day/Crew.tsx`). On your own day Hedra makes a new film on the spot: a toy reads your message out loud (`apps/day/convex/agents/film.ts`). If a film fails, the voice still plays, and with Hedra off everything else works. Two of the eight planners also think with a model at Hedra (`apps/day/convex/agents/hedra.ts`)
- **Photon:** text what went wrong, get the ways out back, answer with a number to keep one. Tried on a real phone over WhatsApp (`apps/day/convex/phone/inbox.ts`, `apps/day/convex/phone/photon.ts`)

All of these run on the live site. The live voices are by ElevenLabs (`apps/day/convex/talk/sound.ts`).

## Log

### 2026-12-25 - 64ab6f2

Built the engine first: a Convex component that gives a running app live copies of itself, called worlds. A world
opens with at most two small writes and copies no rows. Your own functions run in it unchanged, what it wants to send is held
back, and one transaction merges it. Convex features: components, schema, indexes, mutations, scheduled
functions (`packages/elsewhere/src`, `examples/convex-tour-chat`).

### 2026-12-25 - ff8a7aa

The day planner. Rules decide what works. Eight Mastra agents each mend the day in a world of their own, side by side in one
action, and the screen fills in while they work. Keeping a plan merges its world, checks the day again and lets the messages go. People answer from a link without an account. WorkOS sign-in, speech with AssemblyAI, and a town drawn with three.js. Convex features: realtime queries, actions, crons, scheduled functions, custom JWT auth
(`apps/day/convex/ask.ts`, `apps/day/convex/crew.ts`, `apps/day/convex/letters.ts`, `packages/day-rules/src`).

### 2026-12-25 - 38d608b

Type or say your own day and watch the town being built. Docs with samples that compile. The site is served by Convex next to its backend. Your own Google Calendar
comes in and your own Gmail can send the messages, through Composio. Convex features: static hosting, internal
functions (`apps/day/convex/google/calendar.ts`, `apps/day/convex/google/mail.ts`, `apps/day/src/docs`, `packages/elsewhere/src/component`).

### 2026-12-26 - ecb4423

Text and vector search, files, other components and HTTP actions now work in a world. A second thing to do with it: the dry run, where three agents work on a live shop in copies. One field tells all eight something, such as "not Dad, and home by 5", and every plan is checked against it. Convex features: components, scheduled functions,
actions, the AI gateway (`packages/elsewhere/src/client`, `apps/day/convex/shop`, `apps/day/convex/words/read.ts`).

### 2026-12-26 - 5e26c44

The toys got voices and faces with Hedra: the call from the school, Dad's no, and a film made on the spot for your own
message. Your own AI can take part in the dry run over MCP. A team can share one town. Convex features: HTTP actions, crons, scheduled functions, actions
(`apps/day/convex/agents/film.ts`, `apps/day/convex/shop/guest.ts`, `apps/day/convex/google/sync.ts`, `apps/day/convex/team`).

### 2026-12-26 - 88cda98

The eight became characters: a face, a voice and a belief each, on film with Hedra. Answer the school's call, and the
best one tells you its plan. Then talk to it. What no plan can solve is named. Convex features: realtime queries,
actions, file storage (`apps/day/src/pages/day/Crew.tsx`, `apps/day/convex/talk/plain.ts`, `apps/day/convex/words/check.ts`,
`packages/day-rules/src/unsolved.ts`, `apps/day/convex/shop/runs.ts`).

### 2026-12-26 - 058933c

Drag dinner and Dad answers with his face, live on both phones (`/what-if`). A deadline is kept, two planners argue on film,
and a real phone did a whole day by text. Convex features: realtime queries, mutations, scheduled functions
(`apps/day/convex/weekend`, `apps/day/convex/phone`).

### 2026-12-26 - 44c35d3

The game with Dad opens the front page and leads on to the planners. You can be Dad yourself, lend his side to a second
phone, and get him back. Convex features: realtime queries, mutations, components (`apps/day/src/pages/weekend/Own.tsx`).

### 2026-12-26 - 11685bc

You talk to Dad and he answers in his own voice. Convex features: actions, internal mutations, crons (`apps/day/convex/weekend/voice.ts`).

### 2026-12-26 - 01cdcc5

One story on the front page: move dinner, talk Dad round, then his phone rings and a whole day falls apart. The eight planners
got lines of their own, 28 of them on film, and stay who they are when you talk to them. Convex features: realtime queries, actions, file storage (`apps/day/convex/talk/cast.ts`,
`apps/day/convex/weekend/open.ts`, `apps/day/convex/agents/film.test.ts`).

### 2026-12-26 - 852e643

Your own day comes out right from plain words: shifts, "until 6", "two hours late". One question at a time, and going late is
a choice next to missing it. Convex features: mutations, realtime queries (`apps/day/convex/words/read.ts`, `apps/day/convex/days.ts`,
`packages/day-rules/src/read`).
