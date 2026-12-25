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

export const notHere = (why: string, instead: string) =>
  new ElsewhereError("NOT_IN_A_WORLD", `${why}, so this cannot run inside a world. ${instead}`);

/** An object that can be passed around, but says why not as soon as anything on it is called, except what `allowed` has. */
export const refuse = (why: string, instead: string, allowed: Record<string, unknown> = {}): object =>
  new Proxy(allowed, {
    get: (_, name) =>
      Reflect.get(allowed, name) ??
      (() => {
        throw notHere(why, instead);
      }),
  });
