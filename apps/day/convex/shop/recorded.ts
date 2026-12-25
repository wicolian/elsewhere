// What a model did with the sentences on the page, once, for when there is no model to ask. Each is a real run, written
// down by `scripts/record-shop.ts`: the calls it made, in its order. They go through the same functions as a live agent,
// and the page says that they were recorded.
import type { Infer } from "convex/values";
import type { called } from "./tables";

export type Earlier = {
  says: string;
  /** Which model it was, and on what day. */
  model: string;
  on: string;
  /** One for each of the three. */
  runs: { said: string | null; calls: Pick<Infer<typeof called>, "tool" | "args">[] }[];
};

export const EARLIER: Earlier[] = [];
