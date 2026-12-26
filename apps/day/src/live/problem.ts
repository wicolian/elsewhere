import { ConvexError } from "convex/values";

/** What went wrong, in a sentence for a person. The server's own refusals already are one. */
export const sentence = (error: unknown) =>
  error instanceof ConvexError && typeof error.data === "string"
    ? error.data
    : "That did not work. Check your connection and try again.";

/** Do it. The answer is null, or what went wrong. */
export async function attempt(act: () => Promise<unknown>): Promise<string | null> {
  try {
    await act();
    return null;
  } catch (error) {
    return sentence(error);
  }
}

/** Shows a sentence to whoever is looking. */
export type Tell = (problem: string) => void;

/** Do it, and if it was refused, tell them why. Says whether it was done. */
export async function orTell(tell: Tell, act: () => Promise<unknown>): Promise<boolean> {
  const problem = await attempt(act);
  if (problem) tell(problem);
  return !problem;
}
