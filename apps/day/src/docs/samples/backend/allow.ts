import { createElsewhere } from "convex-elsewhere";
import { components } from "./_generated/api";
import schema from "./schema";

// #region allow
export const { action, query } = createElsewhere(components.elsewhere, schema, {
  allow: {
    // Reading is fine, and so is asking the model. A text or a refund is stopped.
    fetch: ({ method, url }) => method === "GET" || url.host === "api.openai.com",
    search: true,
    jobs: true,
  },
});
// #endregion
