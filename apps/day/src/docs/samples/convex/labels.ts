import { createElsewhere } from "convex-elsewhere";
import { components } from "./_generated/api";
import schema from "./schema";

// #region labels
export const { query, mutation, worlds } = createElsewhere(components.elsewhere, schema, {
  labels: { "orders:sendText": ({ to, text }) => `Text ${to}: ${text}` },
});
// #endregion
