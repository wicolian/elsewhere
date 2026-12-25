import { createElsewhere } from "convex-elsewhere";
import { components } from "./_generated/api";
import schema from "./schema";

export const { query, mutation, action, internalQuery, internalMutation, internalAction, worlds } =
  createElsewhere(components.elsewhere, schema, {
    labels: { "shop:send": ({ to }) => `Text ${to} at closing time` },
  });
