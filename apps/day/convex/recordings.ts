// What a model did on the sample days, once, for when there is no model to ask. Each is a real run: the levers it pulled,
// in its order. They go through the same functions as a live agent, and the page says that they were recorded earlier.
// Only a model's own work belongs in here. What the rules make is never called AI.
import type { TemperKey } from "day-rules";
import type { Pull } from "./crew";

export type Recording = {
  sample: string;
  shock: string;
  /** Which model it was, and on what day. */
  model: string;
  on: string;
  pulls: Partial<Record<TemperKey, Pull[]>>;
};

export const RECORDINGS: Recording[] = [];
