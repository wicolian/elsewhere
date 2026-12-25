import type { FunctionHandle, GenericDataModel, GenericMutationCtx, GenericQueryCtx } from "convex/server";
import type { Value } from "convex/values";
import { step, type AnyCtx } from "./ctx.js";
import { diff, merge, preview } from "./merge.js";
import type { Env } from "./timeline.js";
import type { Clash, ClashKey, Diff, MergeResult, WorldId, WorldInfo } from "./types.js";

/** Each function asks only for what it uses, so most of them also work in an action. */
type CanRead = Pick<GenericQueryCtx<any>, "runQuery">;
type CanRun = Pick<GenericMutationCtx<any>, "runQuery" | "runMutation">;

/** How many jobs one `advance` runs before it lets the caller come back in a new transaction. */
const JOBS_AT_ONCE = 50;

export function createWorlds(env: Env) {
  const { component } = env;
  return {
    /** Open a world. It costs one small write, however big the app is. From inside a world, it opens from that world. */
    async open(
      ctx: CanRun,
      { name, kind = "decision", from, meta = null, clock }: {
        name: string;
        kind?: "decision" | "dream";
        from?: WorldId;
        meta?: Value;
        clock?: number;
      },
    ): Promise<WorldId> {
      const { raw, world } = await step(ctx);
      return await raw.runMutation(component.worlds.open, { name, kind, from: from ?? world?.id ?? null, meta, clock });
    },

    async get(ctx: CanRead, id: WorldId): Promise<WorldInfo | null> {
      const { raw } = await step(ctx);
      return await raw.runQuery(component.worlds.get, { id });
    },

    /** Newest first. `parent: null` asks for the worlds opened from reality. */
    async list(
      ctx: CanRead,
      options: { parent?: WorldId | null; state?: WorldInfo["state"]; limit?: number } = {},
    ): Promise<WorldInfo[]> {
      const { raw } = await step(ctx);
      return await raw.runQuery(component.worlds.list, options);
    },

    /** Everything the world changed and everything it is holding. */
    async diff(ctx: CanRead, id: WorldId): Promise<Diff> {
      const { raw } = await step(ctx);
      return await diff(raw, env, id);
    },

    /** What `merge` would say right now. In a query it stays live while reality moves on. */
    async preview<DataModel extends GenericDataModel>(
      ctx: Pick<GenericQueryCtx<DataModel>, "db" | "runQuery">,
      id: WorldId,
    ): Promise<{ clashes: Clash[] }> {
      const { raw } = await step(ctx);
      return await preview(raw, env, id);
    },

    /** Bring a decision back to what it was opened from. All of it, or on a clash nothing at all. */
    async merge<DataModel extends GenericDataModel>(
      ctx: Pick<GenericMutationCtx<DataModel>, "db" | "runQuery" | "runMutation" | "scheduler">,
      id: WorldId,
      { settle = {} }: { settle?: Record<ClashKey, "reality" | "world"> } = {},
    ): Promise<MergeResult> {
      const { raw } = await step(ctx);
      return await merge(raw, env, id, settle);
    },

    /** Throw a world away, with every world opened from it. */
    async discard(ctx: CanRun, id: WorldId): Promise<void> {
      const { raw } = await step(ctx);
      await raw.runMutation(component.worlds.close, { id, state: "discarded" });
    },

    /** Move the world's clock without running anything. */
    async setClock(ctx: CanRun, id: WorldId, ms: number): Promise<void> {
      const { raw } = await step(ctx);
      await raw.runMutation(component.worlds.setClock, { id, clock: ms });
    },

    /**
     * Let time pass in a world: run the jobs due by `to`, in clock order, each at its own moment. When there is too much
     * for one transaction `done` is false. Call again from a new one.
     */
    async advance(ctx: CanRun, id: WorldId, { to }: { to: number }): Promise<{ ran: number; done: boolean }> {
      const { raw } = await step(ctx);
      let ran = 0;
      while (ran < JOBS_AT_ONCE && !(await halfFull(raw))) {
        const job = await raw.runMutation(component.held.next, { world: id, to });
        if (!job) return { ran, done: true };
        try {
          await raw.runMutation(job.run as FunctionHandle<"mutation">, { ...job.payload, world: id });
        } catch (error) {
          if (isAction(error)) {
            // Actions reach outside, so this one waits for the merge like any other effect.
            const { id: _, ...rest } = job;
            await raw.runMutation(component.held.hold, { world: id, ...rest, due: false });
            continue;
          }
          // As in reality, a job that fails has failed. Its own writes are undone and time goes on.
          console.error(`${job.label} failed in the world ${id}:`, error);
        }
        ran++;
      }
      return { ran, done: false };
    },
  };
}

/** Nothing on a function reference says if it is a mutation or an action, so we find out by trying. */
const isAction = (error: unknown) =>
  error instanceof Error && /but it is defined as Action|is not a mutation/.test(error.message);

/** Has this transaction used half of anything Convex lets it use? In an action there is no transaction to fill. */
async function halfFull({ meta }: AnyCtx) {
  if (!("getTransactionMetrics" in meta)) return false;
  return Object.values(await meta.getTransactionMetrics()).some(({ used, remaining }) => used > remaining);
}
