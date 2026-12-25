import {
  createFunctionHandle,
  getFunctionName,
  type FunctionReference,
  type GenericActionCtx,
  type GenericDataModel,
  type GenericMutationCtx,
} from "convex/server";
import type { Value } from "convex/values";
import { ElsewhereError } from "../errors.js";
import { dbOf, Reality, World, type Env, type RawCtx, type Timeline } from "./timeline.js";
import type { WorldInfo } from "./types.js";

type AnyFunction = FunctionReference<any, any>;
type Args = Record<string, unknown>;
type Kind = "query" | "mutation" | "action";
/** Loosely, whichever ctx Convex gave us. Each kind of function only gets the parts its own ctx has. */
type AnyCtx = GenericMutationCtx<GenericDataModel> & GenericActionCtx<GenericDataModel>;

/** On every ctx we hand out, so `worlds.*` can find its way back to Convex's own. Survives `{ ...ctx }`. */
const SESSION = Symbol("elsewhere");
type Session = { raw: AnyCtx; timeline: Timeline | null; world: WorldInfo | null };

const DAY = 24 * 60 * 60 * 1000;

/** Put everything written so far where others can see it, and stop trusting what we remember. */
async function settle(timeline: Timeline | null) {
  await timeline?.flush();
  timeline?.forget();
}

/** For `worlds.*`: Convex's own ctx, after settling, and the world the caller is in. */
export async function step(ctx: object): Promise<Pick<Session, "raw" | "world">> {
  const session = (ctx as { [SESSION]?: Session })[SESSION];
  if (!session) return { raw: ctx as AnyCtx, world: null };
  await settle(session.timeline);
  return session;
}

export async function findWorld(ctx: Pick<RawCtx, "runQuery">, { component }: Env, id: string): Promise<WorldInfo> {
  const world = await ctx.runQuery(component.worlds.get, { id });
  if (!world) throw new ElsewhereError("WORLD_NOT_FOUND", `There is no world ${id}.`);
  if (world.state !== "open") {
    throw new ElsewhereError("WORLD_CLOSED", `The world "${world.name}" is ${world.state}, so it cannot be used.`);
  }
  return world;
}

/** Run a handler in reality or in a world. */
export async function runIn<T>(
  kind: Kind,
  raw: AnyCtx,
  env: Env,
  worldId: string | undefined,
  handler: (ctx: object) => Promise<T>,
): Promise<T> {
  const world = worldId === undefined ? null : await findWorld(raw, env, worldId);
  const timeline =
    kind === "action" ? null
    : world ? new World(raw, env, world.id)
    : kind === "mutation" ? new Reality(raw, env)
    : null;

  const ctx = {
    ...raw,
    ...(world ? inWorld(raw, env, world, timeline) : inReality(raw, timeline)),
    ...(timeline && { db: dbOf(timeline, raw.db, env.schema) }),
    [SESSION]: { raw, timeline, world } satisfies Session,
  };
  const result = await handler(ctx);
  if (kind === "mutation") await timeline?.flush();
  return result;
}

function inReality(raw: AnyCtx, timeline: Timeline | null) {
  return {
    world: null,
    now: () => Date.now(),
    effect: async (_kind: string, { payload, run }: Effect) => {
      await raw.scheduler.runAfter(0, run, payload);
    },
    ...(timeline && {
      runQuery: settled(timeline, raw.runQuery),
      runMutation: settled(timeline, raw.runMutation),
    }),
  };
}

type Effect = { label: string; payload: Args; run: AnyFunction };

function inWorld(raw: AnyCtx, { component }: Env, world: WorldInfo, timeline: Timeline | null) {
  const hold = async (what: { kind: string; label: string; ticket?: string; due?: boolean; at?: number }, run: AnyFunction, payload: Args = {}) => {
    await raw.runMutation(component.held.hold, {
      world: world.id,
      ticket: null,
      due: false,
      at: world.clock,
      inherited: false,
      ...what,
      payload,
      run: await createFunctionHandle(run),
    });
  };

  const runAt = async (time: number | Date, run: AnyFunction, payload?: Args) => {
    // Schedule for real and cancel, to get an id the app can keep in a `v.id("_scheduled_functions")` field.
    const ticket = await raw.scheduler.runAfter(DAY, run, payload ?? {});
    await raw.scheduler.cancel(ticket);
    // Another component knows nothing of worlds, so a job there must wait for the merge.
    await hold({ kind: "job", label: `Run ${nameOf(run)}`, ticket, due: !isComponent(run), at: Number(time) }, run, payload);
    return ticket;
  };

  /** The functions we call run in the same world, unless they are told otherwise. */
  const alongside = (name: "runQuery" | "runMutation" | "runAction") => {
    const run = settled(timeline, raw[name] as Run);
    return async (target: AnyFunction, args: Args = {}, ...rest: unknown[]) => {
      if (!isComponent(target)) return run(target, { ...args, world: args.world ?? world.id }, ...rest);
      if (name === "runQuery") return run(target, args, ...rest);
      throw notHere("Another component would act for real", "Hand the call to ctx.effect, so it happens if this world merges.");
    };
  };

  return {
    world: { id: world.id, name: world.name, kind: world.kind, clock: world.clock },
    now: () => world.clock,
    effect: (kind: string, { label, payload, run }: Effect) => hold({ kind, label }, run, payload),
    runQuery: alongside("runQuery"),
    runMutation: alongside("runMutation"),
    runAction: alongside("runAction"),
    scheduler: {
      runAt,
      runAfter: (delay: number, run: AnyFunction, payload?: Args) => runAt(world.clock + delay, run, payload),
      cancel: async (ticket: string) => {
        await raw.runMutation(component.held.cancel, { world: world.id, ticket });
      },
    },
    storage: refuse("Files are shared by every world", "Store and read files in reality, and keep only their ids in rows."),
    vectorSearch: () => {
      throw notHere("Vector search only knows the real rows", "Read the rows with an index instead.");
    },
  };
}

type Run = (target: AnyFunction, ...rest: any[]) => Promise<unknown>;

/** What we call can see what we wrote, and we can see what it wrote. */
const settled =
  (timeline: Timeline | null, run: Run): Run =>
  async (...args) => {
    await settle(timeline);
    try {
      return await run(...args);
    } finally {
      timeline?.forget();
    }
  };

const notHere = (why: string, instead: string) => new ElsewhereError("NOT_IN_A_WORLD", `${why}, so this cannot run inside a world. ${instead}`);

/** An object where using anything explains why not. */
const refuse = (why: string, instead: string) =>
  new Proxy({}, {
    get: () => () => {
      throw notHere(why, instead);
    },
  });

/** `components.x.y.z`, as opposed to `api.y.z` or `internal.y.z`. */
const isComponent = (target: AnyFunction) =>
  typeof target !== "string" && (target as { [path: symbol]: unknown })[Symbol.for("toReferencePath")] !== undefined;

function nameOf(run: AnyFunction) {
  try {
    return getFunctionName(run);
  } catch {
    return "a scheduled function";
  }
}

export type { AnyCtx, Value };
