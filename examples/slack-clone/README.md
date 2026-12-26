# Slack Clone, with drafts of a whole workspace

[Slack Clone](https://github.com/sanidhyy/slack-clone) is a team chat by Sanidhya Kumar Verma (MIT). We did not write it. [`elsewhere.patch`](elsewhere.patch) adds [Elsewhere](../../packages/elsewhere) to commit `53fd377`, and is under the same licence.

An admin opens a draft of the workspace, or a helper with an account of its own does. In there, people make channels, write, edit, answer and react with the app's own screens. Nobody else sees any of it. Then somebody makes it live, or throws it away.

## Run it

You need Node 22 and pnpm. Nothing here needs an account.

```sh
git clone https://github.com/wicolian/elsewhere
git clone https://github.com/sanidhyy/slack-clone
cd slack-clone
git checkout 53fd377
git apply ../elsewhere/examples/slack-clone/elsewhere.patch
pnpm install --no-frozen-lockfile
CONVEX_AGENT_MODE=anonymous npx convex dev
```

The last command keeps running. In a second terminal, in the same folder:

```sh
node ../elsewhere/examples/local-auth-keys.mjs http://localhost:3000
node --env-file=.env.local scripts/pip.mjs seed
npx next dev
```

`seed` prints an address. Open it and sign in as `maya@example.com` with `a-made-up-password`. Then let the helper Pip prepare something, and watch the bar at the top:

```sh
node --env-file=.env.local scripts/pip.mjs
```

## What it took

|                        | Files | Lines       |
| ---------------------- | ----: | ----------- |
| The app's own files    |    37 | +44 and -37 |
| New: the engine        |     2 | +14         |
| New: drafts, who may   |     1 | +77         |
| New: the bar on screen |     1 | +141        |
| New: the helper Pip    |     1 | +66         |

Lockfile and generated files are not counted. Nearly all of the app's 37 files changed one import. An AI agent had it working three minutes after the install line. It had read the app and our docs before.

## What we ran into

- **Uploads.** The app asks for an upload address before it sends a picture, and a world cannot give one. That one hook, `use-generate-upload-url.ts`, still imports from `convex/react`. The file is uploaded for real, and only the message about it is in the draft.
- **Windows at the root.** The app draws its dialogs next to the page and not inside it. So `<World>` had to go around both, in `layout.tsx`.
- **Addresses.** A channel made in a draft gets a new id when the draft is made live. Whoever stands in it is sent on, with `ids` from the merge.
- **Mixed imports.** Three files imported a builder and the type `QueryCtx` in one line. `npx convex-elsewhere check` found the ones we had missed.

## What does not work

- After "Make it live", every message has the time it was made live, not the time it was written.
- An admin who loses that role can still do an admin's work inside a draft that is older. They cannot make it live: `convex/drafts.ts` asks `ctx.real`. The app's own checks read the rows of the draft.
- Whoever is a member and knows the id of a draft can work in it. Only admins see it listed.
- Signing in and out happens for real, always.
