# Hackathon log

- **Project:** Elsewhere
- **Event:** Build Break
- **What it does:** When one thing breaks your day, eight planners each mend the whole day in a live copy of the database, and only the copy you keep becomes real. Until then nobody hears a word.
- **Live app:** https://elsewhere.kelashik.in
- **Repo:** https://github.com/wicolian/elsewhere
- **Frontend:** Convex static hosting
- **Convex deployment:** https://mellow-iguana-961.convex.cloud
- **Components:** convex-elsewhere, @convex-dev/rate-limiter, @photon-ai/convex, @convex-dev/static-hosting
- **Partner stack:** convex, workos, photon, composio, mastra, assemblyai, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, internal functions, realtime queries, scheduled functions, HTTP actions, crons, custom JWT auth, a component of our own
- **Auth:** WorkOS
- **AI models:** openai/gpt-6-luna, through Convex's AI gateway
- **Started:** 2026-12-25T15:05:24Z
- **Last updated:** 2026-12-25T22:00:35Z

## Partner evidence

- **Convex:** the whole backend, the site itself, and our own component that opens, compares and merges live copies of a database (`packages/elsewhere/src`, `apps/day/convex/crew.ts`, `apps/day/convex/ask.ts`, `apps/day/convex/convex.config.ts`)
- **WorkOS:** AuthKit sign-in in the browser, its tokens checked by Convex (`apps/day/convex/auth.config.ts`, `apps/day/src/live/account.tsx`)
- **Photon:** break your day from WhatsApp or iMessage, get the first three days that work, and keep one with a number (`apps/day/convex/phone/photon.ts`, `apps/day/convex/phone/inbox.ts`, `apps/day/convex/http.ts`)
- **Composio:** reads one day of your Google Calendar, writes the new day back when you press the button, and sends your messages from your own Gmail (`apps/day/convex/google/composio.ts`, `apps/day/convex/google/calendar.ts`, `apps/day/convex/google/mail.ts`)
- **Mastra:** each of the eight is a Mastra agent with ten tools, and every tool works inside that agent's copy. Code lists what can be done and checks every turn, so a small model is enough (`apps/day/convex/think.ts`, `packages/day-rules/src/plan/ways.ts`)
- **AssemblyAI:** say your day out loud, streamed from the browser with a token that lasts a minute (`apps/day/convex/voice.ts`)
- **Sentry:** errors in the browser and in the functions, without anybody's words in them (`apps/day/convex/report.ts`, `apps/day/src/site/watch.ts`)

On the live site the eight agents think with a real model, and speaking your day works. Composio has its keys, but it needs
sign-in, and WorkOS, Photon and Sentry have no keys there so far. The page only shows what is switched on.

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
