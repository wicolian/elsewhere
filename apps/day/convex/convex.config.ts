import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import photon from "@photon-ai/convex/convex.config.js";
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
    // The model that reads every day and every trouble somebody types, such as openai/gpt-6-luna. Without a name the rules read
    // them, and the model above only helps where the rules are not sure.
    READER_MODEL: v.optional(v.string()),
    // The model that looks over a day once it is read, for what every sensible person knows. Without a name nobody does.
    SENSE_MODEL: v.optional(v.string()),
    // Any endpoint that speaks the OpenAI chat completions format. Without one the name goes to Convex's AI gateway.
    AGENT_BASE_URL: v.optional(v.string()),
    AGENT_API_KEY: v.optional(v.string()),
    // "none" for a model of that endpoint that would think out loud first.
    AGENT_REASONING: v.optional(v.string()),
    // Hedra, where two of the eight think on the sample days. Without a key all eight think with the model above.
    HEDRA_API_KEY: v.optional(v.string()),
    HEDRA_MODEL: v.optional(v.string()),
    // Speaking your day out loud.
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    // The voices of the planners.
    ELEVENLABS_API_KEY: v.optional(v.string()),
    // Texting your day, over Photon. All three, and `APP_ORIGIN` for the links in a text, or it is off.
    PHOTON_PROJECT_ID: v.optional(v.string()),
    PHOTON_API_KEY: v.optional(v.string()),
    PHOTON_WEBHOOK_SECRET: v.optional(v.string()),
    // "whatsapp", "imessage" or both with a comma. Both without it.
    PHOTON_CHANNELS: v.optional(v.string()),
    // Somewhere else than Photon's own API: `scripts/fake-photon.ts` while developing.
    PHOTON_BASE_URL: v.optional(v.string()),
    // Your own calendar in and out, and messages from your own mail, through Composio. Each part is off without its ids.
    COMPOSIO_API_KEY: v.optional(v.string()),
    COMPOSIO_CALENDAR_AUTH: v.optional(v.string()),
    COMPOSIO_GMAIL_AUTH: v.optional(v.string()),
    // "on": today and tomorrow follow a connected calendar by themselves, and the eight start when that breaks a day.
    CALENDAR_SYNC: v.optional(v.string()),
    // Only for the stand-in in `scripts/fake-composio.ts`.
    COMPOSIO_BASE_URL: v.optional(v.string()),
    // Where the site lives, for links in mails and texts, and for the way back from Google. More than one with commas, the first is the one in mails.
    APP_ORIGIN: v.optional(v.string()),
    // Where to tell what broke: the kind of error and the place, never the words. Nobody is told without it.
    SENTRY_DSN: v.optional(v.string()),
    // "on": also what the planners do, how long it takes and what it costs, see `agents/trace.ts`. "words" is only for a server
    // without visitors: then what a model reads and says about our sample days goes along.
    SENTRY_TRACES: v.optional(v.string()),
    SENTRY_ENVIRONMENT: v.optional(v.string()),
    SENTRY_RELEASE: v.optional(v.string()),
  },
});
app.use(elsewhere);
app.use(rateLimiter);
app.use(photon);
app.use(staticHosting, { httpPrefix: "/" });

export default app;
