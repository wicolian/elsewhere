import type { TemperKey } from "day-rules";

/**
 * What the planners most often say about the sample days, word for word as on their films. Each is filmed once with Hedra,
 * voice and lips together: the first line of a planner is `/pitch/<planner>-1.mp4`. Whatever else they say has the same voice,
 * made on the spot. A line belongs in here only once its film is there: these were filmed again for the words in `pitch.ts`.
 */
const FILMED: Partial<Record<TemperKey, string[]>> = {};

/** The film of a planner that says these very words, if there is one. */
export function filmOf(planner: string, words: string): string | null {
  const n = FILMED[planner as TemperKey]?.indexOf(words) ?? -1;
  return n < 0 ? null : `/pitch/${planner}-${n + 1}.mp4`;
}
