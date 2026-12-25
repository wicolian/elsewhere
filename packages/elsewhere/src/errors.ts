import { ConvexError } from "convex/values";

export type ElsewhereCode =
  | "NOT_IN_A_WORLD"
  | "WORLD_NOT_FOUND"
  | "WORLD_CLOSED"
  | "DREAMS_DO_NOT_MERGE"
  | "UNKNOWN_TABLE";

/** Every error Elsewhere throws. `error.data.code` survives the trip to the browser. */
export class ElsewhereError extends ConvexError<{ code: ElsewhereCode; message: string }> {
  constructor(code: ElsewhereCode, message: string) {
    super({ code, message });
    this.name = "ElsewhereError";
  }
}
