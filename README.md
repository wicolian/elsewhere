# Elsewhere

**Your day just fell apart. Here are eight that still work.**

School calls: Leo has a fever. Now the dentist, the pitch, lunch with Dad and the birthday dinner no longer fit, and somebody has to tell everybody. Elsewhere shows your day as a road through a paper town. When something breaks the road, eight planners each mend the whole day, each in a live copy of its own. You walk into one, change it, and make it real. Until then nobody hears a word. After that there is a message for everybody who has to know, with a link to say yes or no.

**[Break a day now](https://elsewhere.kelashik.in/demo?broke=fever)**: no account, nothing to install.

![A paper town with a road through it. The road is broken where the day no longer works.](apps/day/public/card.jpg)

## Two minutes

1. [Break a sample day](https://elsewhere.kelashik.in/demo?broke=fever) and press "Find me a day that works".
2. Open one of the eight. Tap a house to move it or to give it to somebody else. The checker answers at once.
3. Press "Make this my day". On this made-up day the app plays the people, and a few seconds later one of them says no. Ask again, and eight more are there.
4. [Type your own day](https://elsewhere.kelashik.in/new). The town grows while you type. A small day may have fewer than eight ways out, and then you see fewer. When nothing works, the page says so and asks who could help.

The [judges' page](https://elsewhere.kelashik.in/docs/judges) has the same path with more links.

## What is new here

Agents are good at having ideas and bad at being careful with your real things. So each of the eight planners works in a **world**: a copy of the running database that opens with at most two small writes, however much is in it. The app's own queries and mutations run in it unchanged, the screen shows it live, and nothing in it can reach anybody. Keeping a plan is one transaction, and the messages it was holding go out with it.

That part is a Convex component any app can use: [`packages/elsewhere`](packages/elsewhere). [Install it with one line](https://elsewhere.kelashik.in/docs/engine), change one import, and your functions can run in a world too. [`examples/convex-tour-chat`](examples/convex-tour-chat) is Convex's own demo with that import changed.

A planner is an AI agent when a model is switched on, and plain rules otherwise. Every plan says which one made it, and the judges' page says which it is on the live site right now. An AI never decides whether a day works. [`packages/day-rules`](packages/day-rules) does: plain code that knows who is where, who may look after a child, and how long the way takes. It checks every plan, in the browser and on the server.

## Reading the code

| To see                                 | Start at                                                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Eight planners, one world each         | [`apps/day/convex/crew.ts`](apps/day/convex/crew.ts), then [`think.ts`](apps/day/convex/think.ts)   |
| What an agent may do                   | [`apps/day/convex/levers.ts`](apps/day/convex/levers.ts)                                            |
| Keeping a plan, and who hears about it | [`apps/day/convex/ask.ts`](apps/day/convex/ask.ts), then [`letters.ts`](apps/day/convex/letters.ts) |
| Your calendar in, the new day back out | [`apps/day/convex/google/calendar.ts`](apps/day/convex/google/calendar.ts)                          |
| How a world shows rows it never copied | [`packages/elsewhere/src/client/ctx.ts`](packages/elsewhere/src/client/ctx.ts)                      |
| What "works" means                     | [`packages/day-rules/src`](packages/day-rules/src)                                                  |
| The town                               | [`apps/day/src/town`](apps/day/src/town)                                                            |

## Run it

Node 22 and pnpm. No account needed: Convex runs on your machine.

```sh
pnpm install
cd apps/day
pnpm dev:convex
```

Leave that running. When it says "Convex functions ready", run `pnpm dev` in the same folder in another terminal. The site is at http://127.0.0.1:5273.

Without any keys everything works except signing in, speaking, texting, and your own calendar and mail, and the eight plans come from the rules. The site says so. [`convex.config.ts`](apps/day/convex/convex.config.ts) lists each key and what it switches on.

`pnpm test` in the root folder tests the engine, the day rules and the app.

The build log is in [`hackathon.md`](hackathon.md).
