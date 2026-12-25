import { defineApp } from "convex/server";
import { v } from "convex/values";
import elsewhere from "convex-elsewhere/convex.config";

const app = defineApp({
  env: {
    TOGETHER_API_KEY: v.string(),
  },
});

app.use(elsewhere);

export default app;
