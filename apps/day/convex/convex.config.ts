import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import photon from "@photon-ai/convex/convex.config.js";
import elsewhere from "convex-elsewhere/convex.config";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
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
    // Texting your day, over Photon. All three, and the address of the site for the links in a text, or it is off.
    PHOTON_PROJECT_ID: v.optional(v.string()),
    PHOTON_API_KEY: v.optional(v.string()),
    PHOTON_WEBHOOK_SECRET: v.optional(v.string()),
    SITE_URL: v.optional(v.string()),
    // "whatsapp", "imessage" or both with a comma. Both without it.
    PHOTON_CHANNELS: v.optional(v.string()),
    // Somewhere else than Photon's own API: `scripts/fake-photon.ts` while developing.
    PHOTON_BASE_URL: v.optional(v.string()),
  },
});
app.use(elsewhere);
app.use(rateLimiter);
app.use(photon);

export default app;
