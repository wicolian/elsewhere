# Tour Chat, with a copy you can try things in

This is [Convex Tour Chat](https://github.com/convex/convex-tour-chat), the app from the Convex tutorial, by Convex and Ian Macartney (MIT, see `LICENSE`). It is branch `3-ai` at commit `ff14490`. We did not write it. We added [Elsewhere](../../packages/elsewhere) to it.

Press "Try it in a copy" and the chat opens twice: the real one, and a copy that only you change. Send, edit or like something in the copy. Ask `@ai` something. The real chat does not move and the AI is not called. Then make it real, or throw it away.

## What changed in the app

Nine lines added and five removed, in five files. No function was rewritten.

```diff
  convex/convex.config.ts
+ import elsewhere from "convex-elsewhere/convex.config";
+ app.use(elsewhere);

  convex/messages.ts
- import { query, mutation } from "./_generated/server";
+ import { query, mutation } from "./elsewhere";

  convex/ai.ts
- import { action, env } from "./_generated/server";
+ import { env } from "./_generated/server";
+ import { action } from "./elsewhere";

  src/App.tsx
- import { useQuery, useMutation } from "convex/react";
+ import { useQuery, useMutation } from "convex-elsewhere/react";

  src/main.tsx
- import App from "./App";
+ import Copy from "./Copy";
-       <App />
+       <Copy />
```

## What is new

| File | Lines | What |
|---|---:|---|
| `convex/elsewhere.ts` | 9 | the setup from the Elsewhere README, and a sentence for the held AI call |
| `convex/worlds.ts` | 40 | open, review, refresh, merge, discard |
| `src/Copy.tsx` | 129 | the two chats and the list of changes |
| `src/Copy.css` | 151 | their layout |

`<App />` is on the screen twice. The second one sits in `<World id={id}>`. That is the only difference between them. When the copy is made real or thrown away, in this window or any other, its `<World>` shows `closed` instead: the button to open a new one.

## Good to know

- The demo only ever added rows, so two people could never disagree about one. A commit of its own, before Elsewhere, lets people edit their own message. It is plain Convex.
- The copy shows the chat as it was when you opened it. "Get new real messages" brings it up to date and keeps what you changed. A copy left alone for a day is thrown away by itself.
- The demo has no sign-in. Anyone can edit any message or use any copy if they call the functions directly. A real app checks the user in `edit` and in `convex/worlds.ts`.
- `init.ts` still uses Convex's own builder. It only reads and schedules. A file that writes must be switched, or its writes show up in open copies. `npx convex-elsewhere check` finds the ones that are not.

## Run it

```sh
pnpm install
export CONVEX_AGENT_MODE=anonymous
npx convex dev --run init --local-cloud-port 3510 --local-site-port 3511
# The first start stops and asks for a key. In a second terminal, while it runs:
npx convex env set TOGETHER_API_KEY no-key
npx vite --host 127.0.0.1 --port 5373
```

With a made-up key everything works except the AI's answer: the call goes out after the merge and is refused. With a real key from together.ai, the answer arrives in the real chat.
