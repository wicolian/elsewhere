import { createElsewhere } from "convex-elsewhere";
import { components } from "./_generated/api";
import schema from "./schema";

export const { query, mutation, action, worlds } = createElsewhere(
  components.elsewhere,
  schema,
);
