import type { FunctionHandle } from "convex/server";
import type { AnyCtx } from "./session.js";
import type { Env } from "./timeline.js";

/** How many jobs one call runs before it lets the caller come back in a new transaction. */
const JOBS_AT_ONCE = 50;

/** Run the jobs due by `to`, in clock order, each at its own moment on the world's clock. */
export async function advance(
  ctx: AnyCtx,
  { component }: Env,
  world: string,
  to: number,
): Promise<{ ran: number; done: boolean }> {
  let ran = 0;
  while (ran < JOBS_AT_ONCE && !(await halfFull(ctx))) {
    const job = await ctx.runMutation(component.held.next, { world, to });
    if (!job) return { ran, done: true };
    try {
      await ctx.runMutation(job.run as FunctionHandle<"mutation">, { ...job.payload, world });
    } catch (error) {
      if (isAction(error)) {
        // Actions reach outside, so this one waits for the merge like any other effect.
        await ctx.runMutation(component.held.putBack, { id: job.id });
        continue;
      }
      // As in reality, a job that fails has failed. Its own writes are undone and time goes on.
      console.error(`${job.label} failed in the world ${world}:`, error);
    }
    ran++;
  }
  return { ran, done: false };
}

/** Nothing on a function reference says if it is a mutation or an action, so we find out by trying. */
const isAction = (error: unknown) =>
  error instanceof Error && /but it is defined as Action|is not a mutation/.test(error.message);

/** Has this transaction used half of anything Convex lets it use? In an action there is no transaction to fill. */
async function halfFull({ meta }: AnyCtx) {
  if (!("getTransactionMetrics" in meta)) return false;
  return Object.values(await meta.getTransactionMetrics()).some(({ used, remaining }) => used > remaining);
}
