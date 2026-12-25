// The levers of a day. These are the app's own functions: you pull them on the real day or in a plan, and an agent pulls
// the very same ones in its copy. The rules and the sentences live in `day-rules`, next to what they do.
import { changes, LeverError, measure, problems, pull } from "day-rules";
import type { Day } from "day-rules";
import { v } from "convex/values";
import type { Infer, PropertyValidators } from "convex/values";
import { CREW, enter, key, refuse } from "./access";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation } from "./elsewhere";
import { retell } from "./letters";
import type { Ctx } from "./letters";
import { asItWas, load, save, shapeOf } from "./rows";
import { pulled } from "./schema";
import type { outcome } from "./schema";

/** Pull one lever, for real or in the copy we are in, and bring everything that follows from it up to date. */
async function pullOn(ctx: Ctx, row: Doc<"days">, name: string, args: Record<string, unknown>): Promise<string> {
  const before = await load(ctx, row);
  const { day: after, says } = explained(() => pull(before, name, args));
  await save(ctx, row, before, after);
  const first = await asItWas(ctx, ctx.world ? after : before);
  const letters = await retell(ctx, row._id, first, after);
  if (ctx.world) await ctx.runMutation(internal.crew.noted, { world: ctx.world.id, doing: says, outcome: { ...sumUp(first, after), letters } });
  return says;
}

export const sumUp = (before: Day, after: Day): Omit<Infer<typeof outcome>, "letters"> => ({
  problems: problems(after).map(({ says }) => says),
  changes: changes(before, after).map(({ says, thing, kind }) => ({ says, thing, kind })),
  measure: measure(before, after),
  shape: shapeOf(after),
});

/** The rules explain a refusal in a sentence. Pass it on to whoever asked. */
export function explained<T>(doing: () => T): T {
  try {
    return doing();
  } catch (error) {
    if (error instanceof LeverError) refuse(error.message);
    throw error;
  }
}

/** For an agent. `crew.ts` has checked its lease, and this checks that the copy is one of this very day. */
export const byCrew = internalMutation({
  args: { day: v.id("days"), pull: pulled },
  returns: v.string(),
  handler: async (ctx, args) => {
    if (!ctx.world) throw new Error("An agent only works in a copy");
    return await pullOn(ctx, (await enter(ctx, args.day, CREW, "change")).day, args.pull.name, args.pull.args);
  },
});

/** The day an agent finds in its copy. */
const lever = <Args extends PropertyValidators>(name: string, args: Args) =>
  mutation({
    args: { day: v.id("days"), ...key, ...args },
    returns: v.string(),
    handler: async (ctx, { day: id, visitor, share, ...given }) => {
      const { day } = await enter(ctx, id as never, { visitor, share } as never, "change");
      await ctx.runMutation(internal.crew.slowDown, { day: day._id, world: ctx.world?.id ?? null });
      return await pullOn(ctx, day, name, given);
    },
  });
