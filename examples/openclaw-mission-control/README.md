# Mission Control, with a night shift

[Mission Control](https://github.com/manish-raana/openclaw-mission-control) is a task board for AI agents by Manish Rana (Apache 2.0). We did not write it. [`elsewhere.patch`](elsewhere.patch) adds [Elsewhere](../../packages/elsewhere) to commit `fecdd3f`, and is under the same licence. It changes the files it names.

Agents work a shift in a copy of the board. They move cards, report progress and hand in documents. In the morning you look at their board, see what changed, and keep it or throw it away.

## Run it

You need Node 22. Nothing here needs an account, and no real agent runs.

```sh
git clone https://github.com/wicolian/elsewhere
git clone https://github.com/manish-raana/openclaw-mission-control
cd openclaw-mission-control
git checkout fecdd3f
git apply ../elsewhere/examples/openclaw-mission-control/elsewhere.patch
npm install
CONVEX_AGENT_MODE=anonymous npx convex dev
```

The last command keeps running. In a second terminal, in the same folder:

```sh
node ../elsewhere/examples/local-auth-keys.mjs http://localhost:5173
npx convex run seed:run
node --env-file=.env.local scripts/night-shift.mjs
npx vite
```

Open http://localhost:5173, sign in as `maya@example.com` with `a-made-up-password`, and press "See their board".

## What it took

|                          | Files | Lines       |
| ------------------------ | ----: | ----------- |
| The app's own files      |    22 | +44 and -27 |
| New: the engine          |     2 | +13         |
| New: shifts, who may     |     1 | +54         |
| New: the bar on screen   |     1 | +96         |
| New: the shift, a script |     1 | +42         |

Lockfile and generated files are not counted. An AI agent had it working in under three minutes from the install line. It had read the app and our docs before.

## What we ran into

- **A web address just works.** OpenClaw reports to `/openclaw/event`. With `?world=` behind it, the same address reports to the copy. An unknown shift gets a 404, and one that is over a 410.
- **A click that calls out by itself.** Two buttons start a real agent with a `fetch` in the browser. No world can hold that back, so those two ask `useWorld()` first and do nothing in a shift.
- **A question asked by hand.** One place uses `convex.query(...)` and not a hook. It read the real board until we passed `world` along. Our package has a `useConvex` for this now, and the patch still does it by hand.
- **Convex moved up.** npm took `convex` from 1.31 to 1.52 by itself, because the engine needs 1.50. Nothing broke.

## What does not work

- Play starts nothing in a shift, for the reason above. An agent that should work in a shift has to be given its address.
- Everybody who is signed in may open, keep and throw away a shift. The app has no roles.
