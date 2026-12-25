import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config";
import elsewhere from "convex-elsewhere/convex.config";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  // The site itself is served from here too and owns the root, so our own endpoints live under /api.
  httpPrefix: "/api",
  env: {
    // Sign-in. Without it the app runs the same, only nobody can sign in.
    WORKOS_CLIENT_ID: v.optional(v.string()),
    // The model the agents think with. Without a name they follow the rules in `day-rules` and need no model at all.
    AGENT_MODEL: v.optional(v.string()),
    // Any endpoint that speaks the OpenAI chat completions format. Without one the name goes to Convex's AI gateway.
    AGENT_BASE_URL: v.optional(v.string()),
    AGENT_API_KEY: v.optional(v.string()),
    // Speaking your day out loud.
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    // Your own calendar in and out, and messages from your own mail, through Composio. Each part is off without its ids.
    COMPOSIO_API_KEY: v.optional(v.string()),
    COMPOSIO_CALENDAR_AUTH: v.optional(v.string()),
    COMPOSIO_GMAIL_AUTH: v.optional(v.string()),
    // Only for the stand-in in `scripts/fake-composio.ts`.
    COMPOSIO_BASE_URL: v.optional(v.string()),
    // Where the site lives, for links in mails and for the way back from Google. More than one with commas, the first is the one in mails.
    APP_ORIGIN: v.optional(v.string()),
    // Where to tell what broke: the kind of error and the place, never the words. Nobody is told without it.
    SENTRY_DSN: v.optional(v.string()),
  },
});
app.use(elsewhere);
app.use(rateLimiter);
app.use(staticHosting, { httpPrefix: "/" });

export default app;
