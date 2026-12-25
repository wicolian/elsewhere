import { v, type PropertyValidators, type Validator } from "convex/values";
import { notHere } from "./errors.js";

// How a function that is called from inside a world shows that it ran there too.
//
// Functions made with Convex's own builders know nothing of worlds. Called from one, they would work on the real rows, and
// nobody would notice. So the call says `world: { calledFrom: id }`, which only our builders understand, and they sign
// the answer. No signature means that the work was done for real, and then the caller has to undo it.

/** With the right `key` a query also says what it looked at. */
export type CalledFrom = { calledFrom: string; key?: string };
export const calledFrom = v.object({ calledFrom: v.string(), key: v.optional(v.string()) });

const SIGNED = "elsewhere";
type Signed = { signed: typeof SIGNED; answer: unknown; reads?: unknown[] };
/** `reads`: what a query looked at, for the function that called it to remember. */
export const sign = (answer: unknown, reads?: unknown[]): Signed => ({
  ...{ signed: SIGNED, answer: answer ?? null },
  ...(reads && { reads }),
});
const isSigned = (answer: unknown): answer is Signed =>
  typeof answer === "object" && answer !== null && (answer as Partial<Signed>).signed === SIGNED;

/** A function that checks what it returns must be allowed to return this too. */
export const orSigned = (returns: PropertyValidators | Validator<any, "required", any>) => {
  const answer =
    "isConvexValidator" in returns ? (returns as Validator<any, "required", any>) : v.object(returns);
  return v.union(
    answer,
    v.object({ signed: v.literal(SIGNED), answer, reads: v.optional(v.array(v.any())) }),
  );
};

type Args = Record<string, unknown>;

/**
 * Call a function in a world. One that is given a `world` by its caller is about worlds and gets just that. For any other
 * that did not run in the world `unaware` makes the error to throw, and is told whether it did its work for real.
 */
export async function callIn(
  world: CalledFrom,
  args: Args,
  call: (args: Args) => Promise<unknown>,
  unaware: (acted: boolean) => Error,
  looked?: (reads: unknown[]) => Promise<void>,
): Promise<unknown> {
  if (args.world !== undefined) return call(args);
  let answer: unknown;
  try {
    answer = await call({ ...args, world });
  } catch (error) {
    // Convex checks the arguments first, so nothing has happened yet.
    if (error instanceof Error && /field `world`/.test(error.message)) throw unaware(false);
    throw error;
  }
  if (!isSigned(answer)) throw unaware(true);
  if (answer.reads) await looked?.(answer.reads);
  return answer.answer;
}

export const unaware = (name: string) =>
  notHere(
    `${name} is made with Convex's own builder and works on the real rows`,
    "Make it with the builders that createElsewhere returns.",
  );
