import type { FunctionHandle } from "convex/server";
import { compareValues, ConvexError, v, type Value } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Id } from "./_generated/dataModel.js";
import { internalMutation, mutation, type MutationCtx, type QueryCtx } from "./_generated/server.js";
import { newIds, rewrite } from "../ids.js";
import { openWorld } from "./scope.js";

// Mutations of other components, called in a world. Those know nothing of worlds and would act for real. So a call is made
// in a transaction that is undone at once. The app gets the answer, and the merge makes the call again for good.

const fields = { run: v.string(), payload: v.any(), answer: v.optional(v.any()) };
type Call = { run: string; payload: Value; answer?: Value };
type Held = Call & { id: Id<"held">; label: string; madeAt: number };

/** The calls a world waits with, and before them those that the worlds it was opened from had made when it left. */
async function callsOf(ctx: QueryCtx, world: Id<"worlds">): Promise<Held[]> {
  const { parent, asOf } = (await ctx.db.get("worlds", world))!;
  const above = parent ? (await callsOf(ctx, parent)).filter(({ madeAt }) => madeAt <= asOf) : [];
  const held = ctx.db.query("held").withIndex("by_state", (q) => q.eq("world", world).eq("state", "held"));
  const mine = (await held.collect()).flatMap(
    ({ _id: id, _creationTime: madeAt, run, label, payload, answer }): Held[] =>
      run === null || answer === undefined ? [] : [{ id, madeAt, run, label, payload, answer }],
  );
  return [...above, ...mine.sort((a, b) => a.madeAt - b.madeAt)];
}

/** Call another component, and wait for the merge to do it for good. */
export const call = mutation({
  args: { world: v.id("worlds"), run: v.string(), payload: v.any(), label: v.string() },
  returns: v.any(),
  handler: async (ctx, { world, label, ...call }) => {
    const { clock: at } = await openWorld(ctx, world);
    const answer = (await rehearse(ctx, [...(await callsOf(ctx, world)), call])).at(-1)!;
    const row = { kind: "call", ticket: null, state: "held", inherited: false } as const;
    await ctx.db.insert("held", { ...row, world, label, at, ...call, answer });
    return answer;
  },
});

/** The calls of a world that would be answered in another way now. */
export const answeredDifferently = mutation({
  args: { world: v.id("worlds") },
  returns: v.array(v.object({ id: v.id("held"), label: v.string(), was: v.any(), now: v.any() })),
  handler: async (ctx, { world }) => {
    const calls = await callsOf(ctx, world);
    const answers = await rehearse(ctx, calls);
    return calls
      .map(({ id, label, answer: was }, n) => ({ id, label, was, now: answers[n]! }))
      .filter(({ was, now }) => compareValues(was, now) !== 0);
  },
});

/** Make these calls, take the answers, and undo it all. */
async function rehearse(ctx: MutationCtx, calls: Call[]): Promise<Value[]> {
  try {
    await ctx.runMutation(internal.calls.makeAndUndo, {
      calls: calls.map(({ run, payload, answer }) => ({ run, payload, answer })),
    });
  } catch (error) {
    const answers = error instanceof ConvexError && (error.data as { answers?: Value[] }).answers;
    if (answers) return answers;
    throw error;
  }
  throw new Error("A rehearsal always ends with an error.");
}

/** Each time a component makes new ids. In the answers they are the ones that the world knows from the first time. */
export const makeAndUndo = internalMutation({
  args: { calls: v.array(v.object(fields)) },
  returns: v.null(),
  handler: async (ctx, { calls }) => {
    const [toNew, toOld] = [new Map<string, string>(), new Map<string, string>()];
    const answers: Value[] = [];
    for (const { run, payload, answer } of calls) {
      const now = (await ctx.runMutation(run as FunctionHandle<"mutation">, rewrite(payload, toNew))) ?? null;
      for (const [old, made] of answer === undefined ? [] : newIds(answer, now)) {
        toNew.set(old, made);
        toOld.set(made, old);
      }
      answers.push(rewrite(now, toOld));
    }
    throw new ConvexError({ answers });
  },
});
