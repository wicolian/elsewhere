import { originOf } from "../parts.ts";
import type { Trouble } from "../problems.ts";

/** The keys of things that nobody can do today, whatever you try. They stay as they are, and the day says so. */
export type Lost = ReadonlySet<string>;
export const NOTHING: Lost = new Set();

/** The problems that something can still be done about. */
export const open = (found: Trouble[], lost: Lost): Trouble[] =>
  lost.size ? found.filter((t) => !t.things.every((thing) => lost.has(originOf(thing.key)))) : found;
