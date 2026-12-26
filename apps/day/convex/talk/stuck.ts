// When no plan saves the day, one planner says what is in the way and asks for the one thing that helps. The words are the same
// on the screen and out loud, and come from the rules.
import type { Opening, TemperKey } from "day-rules";

/** Whoever asks. It believes that nobody should do this alone. */
export const ASKS: TemperKey = "ask";
export const ALONE = "I can’t do this one without you.";
export const stuckAloud = ({ why, asks }: Opening): string => [ALONE, why, asks].join(" ");
