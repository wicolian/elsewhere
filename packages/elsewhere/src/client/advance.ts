import { halfFull } from "../limits.js";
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
    if (await ctx.runMutation(component.held.run, { id: job.id })) ran++;
  }
  return { ran, done: false };
}
