import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import elsewhere from "convex-elsewhere/convex.config";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    // Any endpoint that speaks the OpenAI chat completions format. Without a key the agents run a scripted search.
    AGENT_BASE_URL: v.optional(v.string()),
    AGENT_API_KEY: v.optional(v.string()),
    AGENT_MODEL: v.optional(v.string()),
  },
});
app.use(elsewhere);
app.use(rateLimiter);

export default app;
