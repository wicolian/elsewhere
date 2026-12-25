import type { Sample } from "../types.ts";
import { PARENT } from "./parent.ts";
import { PHOTOGRAPHER } from "./photographer.ts";
import { STUDENT } from "./student.ts";

/** Whole days that run with no model. The first one is the front page. */
export const SAMPLES: readonly Sample[] = [PARENT, PHOTOGRAPHER, STUDENT];
