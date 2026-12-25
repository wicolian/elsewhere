// The one line that lets this app run inside its own copies. The city's functions import their builders from here.
import { createElsewhere } from "convex-elsewhere";
import { components } from "./_generated/api";
import schema from "./schema";

export const { query, mutation, action, internalQuery, internalMutation, internalAction, worlds } =
  createElsewhere(components.elsewhere, schema);
