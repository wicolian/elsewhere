import { createFunctionHandle, getFunctionName, type FunctionReference } from "convex/server";
import type { Value } from "convex/values";
import { notHere, refuse } from "../errors.js";
import { dbOf } from "./db.js";
import { Reality } from "./reality.js";
import { SESSION, settle, type AnyCtx, type Session } from "./session.js";
import type { Env, Timeline } from "./timeline.js";
import type { WorldInfo } from "./types.js";
import { World } from "./world.js";

type AnyFunction = FunctionReference<any, any>;
type Args = Record<string, unknown>;
type Kind = "query" | "mutation" | "action";

const DAY = 24 * 60 * 60 * 1000;

/** Run a handler in reality or in a world. */
export async function runIn<T>(
  kind: Kind,
  raw: AnyCtx,
  env: Env,
  world: WorldInfo | null,
  handler: (ctx: object) => Promise<T>,
): Promise<T> {
  const timeline =
    kind === "action"
      ? null
      : world
        ? new World(raw, env, world.id)
        : kind === "mutation"
          ? new Reality(raw, env)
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
      runQuery: settled(timeline, raw.runQuery as Run),
      runMutation: settled(timeline, raw.runMutation as Run),
    }),
  };
}

type Effect = { label: string; payload: Args; run: AnyFunction };

function inWorld(raw: AnyCtx, { component, labels }: Env, world: WorldInfo, timeline: Timeline | null) {
  const hold = async (
    what: { kind: string; label: string; ticket?: string; state?: "due"; at?: number },
    run: AnyFunction,
    payload: Args = {},
  ) => {
    await raw.runMutation(component.held.hold, {
      world: world.id,
      ticket: null,
      state: "held",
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
    const state = isComponent(run) ? {} : ({ state: "due" } as const);
    const name = nameOf(run);
    const label = labels[name]?.((payload ?? {}) as Record<string, Value>) ?? `Run ${name}`;
    await hold({ kind: "job", label, ticket, at: Number(time), ...state }, run, payload);
    return ticket;
  };

  /** The functions we call run in the same world, unless they are told otherwise. */
  const alongside = (name: "runQuery" | "runMutation" | "runAction") => {
    const run = settled(timeline, raw[name] as Run);
    return async (target: AnyFunction, args: Args = {}, ...rest: unknown[]) => {
      if (!isComponent(target)) return run(target, { ...args, world: args.world ?? world.id }, ...rest);
      if (name === "runQuery") return run(target, args, ...rest);
      throw notHere(
        "Another component would act for real",
        "Hand the call to ctx.effect, so it happens if this world merges.",
      );
    };
  };

  return {
    world,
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
    storage: refuse(
      "Files are shared by every world",
      "Store and delete files in reality, and keep only their ids in rows.",
      readsOf(raw.storage as object as Args),
    ),
    vectorSearch: () => {
      throw notHere("Vector search only knows the real rows", "Read the rows with an index instead.");
    },
  };
}

type Run = (target: AnyFunction, ...rest: any[]) => Promise<unknown>;

/** Looking at a file changes nothing. Which of these there are depends on the kind of function. */
const readsOf = ({ getUrl, getMetadata, get }: Args) => ({ getUrl, getMetadata, get });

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

/** `components.x.y.z`, as opposed to `api.y.z` or `internal.y.z`. */
const isComponent = (target: AnyFunction) =>
  typeof target !== "string" &&
  (target as { [path: symbol]: unknown })[Symbol.for("toReferencePath")] !== undefined;

function nameOf(run: AnyFunction) {
  try {
    return getFunctionName(run);
  } catch {
    return "a scheduled function";
  }
}
