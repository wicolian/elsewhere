# AI Town, and what if

[AI Town](https://github.com/a16z-infra/ai-town) is a small town of AI characters who walk around and talk, by a16z-infra (MIT). We did not write it. [`elsewhere.patch`](elsewhere.patch) adds [Elsewhere](../../packages/elsewhere) to commit `9a1bd4c`, and is under the same licence.

Press "What if?" and the real town stands still while a copy goes on living. People walk, talk and remember in there. You can join them, or let a script send everybody to the tent. Keep the copy, and the real town goes on from there. Throw it away, and it goes on from where it stood.

## Run it

You need Node 22. Nothing here needs an account.

```sh
git clone https://github.com/wicolian/elsewhere
git clone https://github.com/a16z-infra/ai-town
cd ai-town
git checkout 9a1bd4c
git apply ../elsewhere/examples/ai-town/elsewhere.patch
npm install
CONVEX_AGENT_MODE=anonymous npx convex dev
```

The last command keeps running. In a second terminal, in the same folder:

```sh
node scripts/pretend-model.mjs &
npx convex run init
npx vite
```

Open http://localhost:5173/ai-town and press "What if?". Or start one from the terminal, and watch who comes:

```sh
node --env-file=.env.local scripts/what-if.mjs
```

The people think with [Ollama](https://ollama.com), if you have it. We had no model on our machine: `pretend-model.mjs` answers in its place with six ready-made sentences. So we have seen the copy work, and not a clever conversation in it.

## What it took

|                              | Files | Lines        |
| ---------------------------- | ----: | ------------ |
| The app's own files          |    30 | +105 and -76 |
| New: the engine              |     2 | +25          |
| New: what keeps a copy going |     1 | +154         |
| New: the bar on screen       |     1 | +78          |
| New: two scripts             |     2 | +54          |

Lockfile and generated files are not counted. An AI agent had it working in under eight minutes from the install line, and then found and fixed one more error on the screen. It had read the app and our docs before.

## What we ran into

- **The town lives in actions.** One action moves everybody for 30 seconds and then schedules itself. Thinking is an action too. A world holds a scheduled action until the merge, because an action can reach outside. So the copy stood still. `live` in `convex/copies.ts` runs them in the copy, one after the other. Those 60 lines are the price of this app.
- **The town is one row.** It changes every second. If the real town went on as well, both would have changed it, and keeping the copy would clash. So the real town is frozen meanwhile, with the app's own Freeze. If somebody unfreezes it, "Keep it" is gone and the copy can only be thrown away.
- **Two renderers.** The map is drawn by Pixi, and React does not carry a context over to it. The app hands `ConvexProvider` over by hand. `<World>` needs the same.
- **Calls by hand.** The app sends moves with `convex.mutation(...)` and waits with `convex.watchQuery(...)`. We passed `world` along ourselves. Our package has a `useConvex` for this now, and with it 24 changed lines in two files are 6.
- **An old setting.** `tsconfig.json` said `"moduleResolution": "node"`, and TypeScript did not find our package. The patch says `"bundler"`. The package is fixed now, and needs neither.

## What does not work

- The real town and the copy cannot both live and then be merged.
- The app has no sign-in, so anybody who can open it can start a copy, keep it or throw it away.
- A thought that is halfway when you press "Keep it" is lost. The app gives up on it after two minutes and goes on.
- A copy ends after an hour, and the real town wakes up by itself.
