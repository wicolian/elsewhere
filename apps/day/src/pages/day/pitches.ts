import type { TemperKey } from "day-rules";

/**
 * What the planners most often say about the sample days, word for word as on their films. Each was filmed once with Hedra,
 * voice and lips together. Whatever else they say has the same voice, made on the spot.
 */
const DAD_HELPS =
    "I have a plan. The big pitch stays at 11:30 am. Dad has Leo. Not today: Swim with Leo. It works if Dad, Jo and the dentist say yes.",
  JO_HELPS =
    "I have a plan. The big pitch goes online. Jo has Leo. Not today: Lunch with Dad. It works if Maya and Jo say yes.";
const FILMED: Partial<Record<TemperKey, string[]>> = {
  keep: [DAD_HELPS, JO_HELPS],
  people: [DAD_HELPS],
  ask: [JO_HELPS],
  big: ["I have a plan. The big pitch goes online. Not today: Lunch with Dad. It works if Maya says yes."],
  quiet: [
    "I have a plan. The big pitch stays at 11:30 am. Dad has Leo. Not today: Dentist and Swim with Leo. It works if Dad, Jo and the dentist say yes.",
  ],
};

/** The film of a planner that says these very words, if there is one. */
export function filmOf(planner: string, words: string): string | null {
  const n = FILMED[planner as TemperKey]?.indexOf(words) ?? -1;
  return n < 0 ? null : `/pitch/${planner}-${n + 1}.mp4`;
}
