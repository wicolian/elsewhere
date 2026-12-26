import type { Letter } from "./types";

/** A message in a plan. Nobody has it yet, so there is nothing to say about how it got on. */
export const HELD = {
  ...{ id: null, about: [], shows: [], state: "held", partly: false, refused: [], passed: false },
  ...{ mail: null, note: null, link: null, reach: null, waits: null, film: null },
} satisfies Partial<Letter>;
