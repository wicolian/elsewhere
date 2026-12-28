# Elsewhere

**Your son’s school is calling.**

Leo has a fever, and today is your big pitch. The dentist, the pitch, lunch with Dad and the birthday dinner no longer fit. Eight AI planners each try to fix the whole day, each in its own live copy of the database. Open one, change it, and keep it. Then each person sees their own day, with only their part in colour. Whoever is asked for help can say no, and the eight start again around them.

**[Break a day now](https://elsewhere.kelashik.in/demo?broke=fever&see=eight)**. No account, nothing to install. Or [watch the film](https://youtu.be/g2OKwJmLfkc), a minute and a half ([download it](https://github.com/wicolian/elsewhere/raw/main/film/elsewhere.mp4)).

## Or just move one dinner

You want to move Saturday’s dinner. Drag it to Sunday, and Dad sees it move in his own weekend, next to the choir you did not know about. He puts it at five. Or just talk to him: say “You can sing for us!” and he answers out loud, gives up choir and moves dinner himself. Until you both say yes it is a live copy of the database, and nothing has changed for anybody. **[Drag dinner](https://elsewhere.kelashik.in)**, and Dad answers with a face and a voice.

Then ask somebody real. Type a line, and two seconds later a toy says it. Send them the link: they hear it and tap yes or no, and the other toy tells you the answer on your screen, live. Nobody signs in.

[![You drag dinner to Sunday. Dad sees it land next to his choir, answers out loud and puts it at five. You tell him that he can sing for you all at the table, and he moves it to seven himself.](film/preview.webp)](https://youtu.be/g2OKwJmLfkc)

## Built on Convex, and for Convex

An agent is good at ideas and bad at being careful with real things. So we made a Convex component that gives a running app live copies of itself. We call a copy a **world**.

```ts
const world = await worlds.open(ctx, { name: "Plan B" }); // a copy of everything, for at most two small writes
await ctx.runMutation(api.shop.setLoad, { courier, load: 0, world }); // your own function, in the copy
await worlds.diff(ctx, world); // what is different there
await worlds.merge(ctx, world); // keep it, in one transaction
```

- No rows are copied, however big the database is.
- Your own queries and mutations run in a world. In each file you change one import.
- Screens show a world live, like anything else on Convex.
- Texts, mails and scheduled jobs wait inside it until you merge.

[Put it into your own app](https://elsewhere.kelashik.in/docs/engine) with one install line. [`examples/convex-tour-chat`](examples/convex-tour-chat) is Convex's own demo app with worlds in it: nine lines added, in five files. We also put it into [three bigger apps](https://elsewhere.kelashik.in/docs/engine/three-apps) that other people wrote: a team chat, a task board and a small town.

## Try it in three minutes

1. [Show Dad another dinner](https://elsewhere.kelashik.in), and talk him out of choir. Then be Dad yourself, or let somebody next to you be him on their own phone.
2. [Break a sample day](https://elsewhere.kelashik.in/demo?broke=fever&see=eight) and ask for a day that works.
3. Two planners who disagree each say why. Tap who is right: that one makes your day, and tells you its plan. Each of the eight has a face, filmed with Hedra, and a voice of its own.
4. Press “Change it first” and drag something, or say what you want different: "Can the dentist be at four?" It changes its own copy, and takes it back with one tap.
5. Keep it, and see what each person is about to be shown. On this made-up day you then get the phone of one of them. Say no, and all eight go again around them.
6. [Type or say your own day](https://elsewhere.kelashik.in/new), or [keep it in step with your Google calendar](https://elsewhere.kelashik.in/connect/calendar).
7. [A whole team in one town](https://elsewhere.kelashik.in/team): somebody is out sick, and one plan moves several days at once.
8. [Three agents, three copies of a shop](https://elsewhere.kelashik.in/dry-run): see what an agent would do before it does it, or let in an AI of your own over MCP.

## Who decides what

**The agents have the ideas.** Each of the eight is a [Mastra](https://mastra.ai) agent with a character of its own, such as "tell the fewest people". Every plan says how it was made: by the model just now, by the model in a run we recorded earlier for that sample day, or by plain rules when no model could be reached.

**Code decides what works.** [`packages/day-rules`](packages/day-rules) knows who is where, who may look after a child and how long the way takes. It checks every plan, in the browser and on the server. When nothing works it says so. What we measured, and how, is on [one page](https://elsewhere.kelashik.in/docs/numbers).

**Sentry shows where the time goes.** Each ask is one trace, from the button to the eight plans ([`trace.ts`](apps/day/convex/trace.ts)). On your own day only times, counts, names of tools and cost are sent, never your words. Reading those traces took three seconds off a typical wait: [the whole story](https://dev.to/kelashik/eight-agents-had-drafts-in-7-seconds-my-code-kept-the-family-waiting-sentry-challenge-aii), and [the traces to play](https://trace.kelashik.in). On the way we found a bug in Mastra's own exporter for Sentry, and [reported it with a fix](https://github.com/mastra-ai/mastra/issues/34625).

## Where the film came from

Seven films in three days, oldest first. Each one stays up, so you can see how the idea moved.

| When          | Film                                           | Length | What changed                                             |
| ------------- | ---------------------------------------------- | ------ | -------------------------------------------------------- |
| 26 Dec, 15:34 | [The day breaks](https://youtu.be/6czl_vZS85E) | 1:54   | The school calls, and eight planners each show a way out |
| 26 Dec, 17:33 | [Ask Grandma](https://youtu.be/FolxBHMc8mY)    | 2:11   | A toy asks Grandma for help, by video                    |
| 26 Dec, 21:47 | [Dad first](https://youtu.be/QK6-AczsRRk)      | 2:03   | It starts with one dinner and Dad, then the whole day    |
| 27 Dec, 01:07 | [Talk Dad round](https://youtu.be/G-lAXI0rcPE) | 2:11   | You talk to Dad out loud, and he moves dinner himself    |
| 27 Dec, 20:35 | [Dad says no](https://youtu.be/0-w1D9NDMyc)    | 1:35   | Shorter, and Dad says no in the first three seconds      |
| 27 Dec, 21:40 | [Dad sings](https://youtu.be/5FaOpGr8-a4)      | 1:35   | It ends with Dad’s song for Leo                          |
| 28 Dec, 03:10 | [A toy asks](https://youtu.be/g2OKwJmLfkc)     | 1:38   | The one we show now: a toy asks a real person            |

Times are Indian time. How the toys were made, and what they cost, is on [its own page](https://elsewhere.kelashik.in/made).

## Reading the code

| To see                                 | Start at                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Eight copies, opened and merged        | [`apps/day/convex/agents/copies.ts`](apps/day/convex/agents/copies.ts)                                              |
| One planner in its copy                | [`apps/day/convex/agents/planner.ts`](apps/day/convex/agents/planner.ts), then [`crew.ts`](apps/day/convex/crew.ts) |
| What an agent may do                   | [`apps/day/convex/levers.ts`](apps/day/convex/levers.ts)                                                            |
| Keeping a plan, and who hears about it | [`apps/day/convex/ask.ts`](apps/day/convex/ask.ts), then [`letters.ts`](apps/day/convex/letters.ts)                 |
| How a world shows rows it never copied | [`packages/elsewhere/src/client/query.ts`](packages/elsewhere/src/client/query.ts)                                  |
| What "works" means                     | [`packages/day-rules/src`](packages/day-rules/src)                                                                  |

## Run it

Node 22 and pnpm. No account needed: Convex runs on your machine.

```sh
pnpm install
cd apps/day
pnpm dev:convex
```

Leave that running. When it says "Convex functions ready", run `pnpm dev` in the same folder in another terminal. The site is at http://127.0.0.1:5273.

Without keys the sample days play plans that a model made earlier or that the rules make, and the page says which. Signing in, speaking, texting and your own calendar are off. [`convex.config.ts`](apps/day/convex/convex.config.ts) lists each key and what it switches on. Which models read a day of your own is set in [`words/friend.ts`](apps/day/convex/words/friend.ts).

`pnpm test` in the root folder tests the engine, the day rules and the app. The build log is in [`hackathon.md`](hackathon.md).
