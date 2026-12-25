import type { GenericActionCtx, GenericDataModel, GenericMutationCtx } from "convex/server";
import { ElsewhereError } from "../errors.js";
import { Reality } from "./reality.js";
import type { Env, RawCtx, Timeline } from "./timeline.js";
import type { WorldInfo } from "./types.js";
import { World } from "./world.js";

/** Loosely, whichever ctx Convex gave us. Each kind of function only gets the parts its own ctx has. */
export type AnyCtx = GenericMutationCtx<GenericDataModel> & GenericActionCtx<GenericDataModel>;

/** What one function call knows about itself: Convex's own ctx, the world it runs in, and the writes it has not sent yet. */
export type Session = { raw: AnyCtx; world: WorldInfo | null; timeline: Timeline | null };

/** On every ctx we hand out, so `worlds.*` can find its way back to Convex's own. Survives `{ ...ctx }`. */
export const SESSION = Symbol("elsewhere");

/** Send every write so far to where others can see it, and stop trusting what we remember. */
export async function settle(timeline: Timeline | null) {
  await timeline?.flush();
  timeline?.forget();
}

/** For `worlds.*`: the session behind a ctx, settled. A ctx that is not ours is taken for Convex's own. */
export async function sessionOf(ctx: object): Promise<Pick<Session, "raw" | "world">> {
  const session = (ctx as { [SESSION]?: Session })[SESSION];
  if (!session) return { raw: ctx as AnyCtx, world: null };
  await settle(session.timeline);
  return session;
}

export const findWorld = async (ctx: Pick<RawCtx, "runQuery">, { component }: Env, id: string) =>
  mustBeOpen(await ctx.runQuery(component.worlds.get, { id }), id);

export function mustBeOpen(world: WorldInfo | null, id: string): WorldInfo {
  const error = whyNotOpen(world, id);
  if (error) throw error;
  return world!;
}

export function whyNotOpen(world: WorldInfo | null, id: string): ElsewhereError | null {
  if (!world) return new ElsewhereError("WORLD_NOT_FOUND", `There is no world ${id}.`);
  if (world.state === "open") return null;
  return new ElsewhereError(
    "WORLD_CLOSED",
    `The world "${world.name}" is ${world.state}, so it cannot be used.`,
  );
}

/** What a world was opened from, which is also where it merges to. */
export const parentOf = (ctx: AnyCtx, env: Env, world: WorldInfo): Timeline =>
  world.parent ? new World(ctx, env, world.parent) : new Reality(ctx, env);
