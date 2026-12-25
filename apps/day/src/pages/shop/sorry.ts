import { ConvexError } from "convex/values";

/** What went wrong, for a person. */
export const sorry = (error: unknown) =>
  error instanceof ConvexError && typeof error.data === "string"
    ? error.data
    : "That did not work. Please try it again.";
