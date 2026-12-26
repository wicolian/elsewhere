import type { GenericActionCtx, GenericDataModel, GenericMutationCtx, GenericQueryCtx } from "convex/server";
import type { Value } from "convex/values";
import { ElsewhereError } from "../errors.js";
import { advance } from "./advance.js";
import { diff } from "./diff.js";
import { dropFiles } from "./files.js";
import { merge, preview } from "./merge.js";
import { filedBy } from "./places.js";
import { refresh } from "./refresh.js";
import { sessionOf } from "./session.js";
import { answers } from "./three-way.js";
import type { Env } from "./timeline.js";
import type { Clash, Diff, MergeResult, Seen, Settle, WorldId, WorldInfo } from "./types.js";

/** Each function asks only for what it uses, so most of them also work in an action. */
type CanRead = Pick<GenericQueryCtx<any>, "runQuery"> | Pick<GenericActionCtx<any>, "runQuery">;
type CanRun =
  | Pick<GenericMutationCtx<any>, "runQuery" | "runMutation">
  | Pick<GenericActionCtx<any>, "runQuery" | "runMutation">;
type CanReadRows<DataModel extends GenericDataModel> = Pick<GenericQueryCtx<DataModel>, "db" | "runQuery">;
type CanWriteRows<DataModel extends GenericDataModel> = Pick<
  GenericMutationCtx<DataModel>,
  "db" | "runQuery" | "runMutation" | "scheduler" | "storage"
>;

const DAY = 24 * 60 * 60 * 1000;

export function createWorlds<DataModel extends GenericDataModel>(env: Env) {
  const { component } = env;
  return {
    /**
     * Open a world. It costs a few small writes, however big the app is. From inside a world, it opens from that world.
     * Nobody has to remember to close it: after `ttl` milliseconds, a day unless you say otherwise, it is discarded.
     *
     * With `checkReads` the world remembers what its functions look at, and the merge asks about anything there that
     * has changed since, not only about what both sides wrote. That costs one more small write for each function.
     */
    async open(
      ctx: CanRun,
      {
        name,
        kind = "decision",
        from,
        meta = null,
        clock,
        ttl = DAY,
        checkReads,
      }: {
        name: string;
        kind?: "decision" | "dream";
        from?: WorldId;
        meta?: Value;
        clock?: number;
        ttl?: number;
        checkReads?: boolean;
      },
    ): Promise<WorldId> {
      const { raw, world } = await sessionOf(ctx);
      const parent = from ?? world?.id ?? null;
      const { id, litter } = await raw.runMutation(component.worlds.open, {
        name,
        kind,
        from: parent,
        meta,
        clock,
        ttl,
        checkReads,
        filedBy: filedBy(env.schema),
      });
      if (litter) await dropFiles(raw, env);
      return id;
    },

    async get(ctx: CanRead, id: WorldId): Promise<WorldInfo | null> {
      const { raw } = await sessionOf(ctx);
      return await raw.runQuery(component.worlds.get, { id });
    },

    /** Newest first. `parent: null` asks for the worlds opened from reality. */
    async list(
      ctx: CanRead,
      options: { parent?: WorldId | null; state?: WorldInfo["state"]; limit?: number } = {},
    ): Promise<WorldInfo[]> {
      const { raw } = await sessionOf(ctx);
      return await raw.runQuery(component.worlds.list, options);
    },

    /** Everything the world changed and everything it is holding. Without an id, the world this function runs in. */
    async diff(ctx: CanRead, id?: WorldId): Promise<Diff<DataModel>> {
      const { raw, world } = await sessionOf(ctx);
      return (await diff(raw, env, id ?? here(world))) as Diff<DataModel>;
    },

    /** Row and job clashes, live in a query. Only `merge` checks answers from other components. */
    async preview(ctx: CanReadRows<DataModel>, id?: WorldId): Promise<{ clashes: Clash[] }> {
      const { raw, world } = await sessionOf(ctx);
      return await preview(raw, env, id ?? here(world));
    },

    /**
     * Bring a decision back to what it was opened from. All of it, or on a clash nothing at all.
     *
     * `settle` answers clashes by their key. Give the clashes that were on the screen as `seen`, and an answer only
     * counts while both sides are still what the person saw.
     */
    async merge(
      ctx: CanWriteRows<DataModel>,
      id: WorldId,
      { settle = {}, seen }: { settle?: Settle; seen?: Seen[] } = {},
    ): Promise<MergeResult> {
      const { raw } = await sessionOf(ctx);
      return await merge(raw, env, id, answers(settle, seen));
    },

    /**
     * Catch up with what the world was opened from. It keeps its own changes, and what both sides changed is a clash, as
     * it was before. Worlds opened from this one do not move: they go on seeing what they saw.
     */
    async refresh(ctx: CanWriteRows<DataModel>, id: WorldId): Promise<{ clashes: Clash[] }> {
      const { raw } = await sessionOf(ctx);
      return await refresh(raw, env, id);
    },

    /** Throw a world away, with every world opened from it. */
    async discard(ctx: CanRun, id: WorldId): Promise<void> {
      const { raw } = await sessionOf(ctx);
      const { litter } = await raw.runMutation(component.worlds.close, { id, state: "discarded" });
      if (litter) await dropFiles(raw, env);
    },

    /** Move the world's clock without running anything. */
    async setClock(ctx: CanRun, id: WorldId, ms: number): Promise<void> {
      const { raw } = await sessionOf(ctx);
      await raw.runMutation(component.worlds.setClock, { id, clock: ms });
    },

    /** Let time pass in a world and run what is due. While `done` is false there is more: call again from a new transaction. */
    async advance(ctx: CanRun, id: WorldId, { to }: { to: number }): Promise<{ ran: number; done: boolean }> {
      const { raw } = await sessionOf(ctx);
      return await advance(raw, env, id, to);
    },
  };
}

function here(world: WorldInfo | null): WorldId {
  if (world) return world.id;
  throw new ElsewhereError(
    "WORLD_NOT_FOUND",
    "This runs in reality. Say which world you mean, or call it in one.",
  );
}
