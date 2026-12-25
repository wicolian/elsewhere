// The one line that lets this app run inside its own copies. Everything that touches a day imports its builders from
// here. The desk (asks and agents) is about copies, so it uses Convex's own.
import { createElsewhere } from "convex-elsewhere";
import { components } from "./_generated/api";
import { GATEWAY } from "./gateway";
import schema from "./schema";

export const { query, mutation, internalQuery, internalMutation, internalAction, worlds } = createElsewhere(
  components.elsewhere,
  schema,
  // An agent of the shop thinks inside its copy, so its model may be asked from there. Nothing else goes out.
  { allow: { fetch: ({ url }) => url.origin === new URL(process.env.AGENT_BASE_URL ?? GATEWAY).origin } },
);
