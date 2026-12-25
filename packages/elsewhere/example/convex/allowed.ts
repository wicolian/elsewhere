import { createElsewhere } from "convex-elsewhere";
import { components } from "./_generated/api";
import schema from "./schema";

// The same builders, for functions that may do in a world what it refuses otherwise.

const { query } = createElsewhere(components.elsewhere, schema, { allow: { jobs: true } });

export const jobs = query({
  args: {},
  handler: (ctx) => ctx.db.system.query("_scheduled_functions").collect(),
});
