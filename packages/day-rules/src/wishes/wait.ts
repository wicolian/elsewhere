import { originOf } from "../parts.ts";
import type { Day, Thing } from "../types.ts";

/** They said that this thing can wait. */
export const mayWait = ({ wishes }: Day, { key }: Pick<Thing, "key">): boolean =>
  wishes !== undefined && wishes.some((one) => one.kind === "wait" && one.thing === originOf(key));
