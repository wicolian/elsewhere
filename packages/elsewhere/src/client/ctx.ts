import {
  createFunctionHandle,
  getFunctionName,
  type FunctionHandle,
  type FunctionReference,
} from "convex/server";
import type { Value } from "convex/values";
import { notHere } from "../errors.js";
import { callIn, unaware } from "../signed.js";
import { dbOf } from "./db.js";
import { storageOf } from "./files.js";
import { keepInside, unguarded } from "./outside.js";
import { Reality } from "./reality.js";
import { SESSION, settle, type AnyCtx, type Session } from "./session.js";
import type { Env, Timeline } from "./timeline.js";
import type { WorldInfo } from "./types.js";
import { vectorSearchOf } from "./vector-search.js";
import { World } from "./world.js";

type AnyFunction = FunctionReference<any, any>;
type Args = Record<string, unknown>;
type Kind = "query" | "mutation" | "action";

const DAY = 24 * 60 * 60 * 1000;

/** Run a handler in reality or in a world. */
export async function runIn<T>(
  kind: Kind,
  given: AnyCtx,
  env: Env,
  world: WorldInfo | null,
  handler: (ctx: object) => Promise<T>,
): Promise<T> {
  // Only an action can reach the outside, and in a world it must not.
  const isInside = kind === "action" && world !== null;
  const raw = isInside ? unguarded(given) : given;
  const timeline =
    kind === "action"
      ? null
      : world
        ? new World(raw, env, world.id)
        : kind === "mutation"
          ? new Reality(raw, env)
          : null;

  /** What went wrong and must not be forgotten, even if the app catches the error. */
  const leaks: Error[] = [];
  const ctx = {
    ...raw,
    ...(world ? inWorld(raw, env, world, timeline, leaks) : inReality(raw, timeline)),
    ...(timeline && { db: dbOf(timeline, raw, env) }),
    ...(kind !== "action" && { real: readsOf(raw.db as object as Args) }),
    [SESSION]: { raw, timeline, world } satisfies Session,
  };
  const result = await (isInside ? keepInside(env.allow.fetch, () => handler(ctx)) : handler(ctx));
  if (leaks[0]) throw leaks[0];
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

function inWorld(raw: AnyCtx, env: Env, world: WorldInfo, timeline: Timeline | null, leaks: Error[]) {
  const { component, labels } = env;
  const hold = async (
    what: { kind: string; label: string; ticket?: string; name?: string; state?: "due"; at?: number },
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
      run: await handleOf(run),
    });
  };

  const runAt = async (time: number | Date, run: AnyFunction, payload?: Args) => {
    // Schedule for real and cancel, to get an id the app can keep in a `v.id("_scheduled_functions")` field. An action
    // can stop between the two, so what it schedules is a function that does nothing.
    const ticket = timeline
      ? await raw.scheduler.runAfter(DAY, run, payload ?? {})
      : await raw.scheduler.runAfter(
          DAY,
          (await handleOf(component.held.nothing)) as FunctionHandle<"mutation">,
          {},
        );
    await raw.scheduler.cancel(ticket);
    // Another component knows nothing of worlds, so a job there must wait for the merge.
    const state = isComponent(run) ? {} : ({ state: "due" } as const);
    const name = nameOf(run);
    const label = labels[name]?.((payload ?? {}) as Record<string, Value>) ?? `Run ${name}`;
    // The list of jobs would call it by the name of the function that does nothing.
    const alias = timeline ? undefined : name.replace(":", ".js:");
    await hold({ kind: "job", label, ticket, name: alias, at: Number(time), ...state }, run, payload);
    return ticket;
  };

  /** The functions we call run in the same world, unless they are told otherwise. */
  const alongside = (name: "runQuery" | "runMutation" | "runAction") => {
    const run = settled(timeline, raw[name] as Run);
    return async (target: AnyFunction, args: Args = {}, ...rest: unknown[]) => {
      if (!isComponent(target)) {
        await mustBeAWorld(args.world);
        return callIn(
          world.id,
          args,
          (args) => run(target, args, ...rest),
          (acted) => {
            const error = unaware(nameOf(target));
            if (acted) leaks.push(error);
            return error;
          },
        );
      }
      if (name === "runQuery") return run(target, args, ...rest);
      throw notHere(
        "Another component would act for real",
        "Hand the call to ctx.effect, so it happens if this world merges.",
      );
    };
  };

  /** A `world` the app passes on itself. If it means something else there, like a level, the function is not for here. */
  const mustBeAWorld = async (id: unknown) => {
    if (typeof id !== "string" || id === world.id) return;
    if (!(await raw.runQuery(component.worlds.get, { id }))) {
      throw notHere(
        `"${id}" is no world, and a function with a \`world\` argument of its own works on the real rows`,
        "Give that argument another name.",
      );
    }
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
        await raw.runMutation(component.held.end, { world: world.id, ticket, kind: "cancel" });
      },
    },
    storage: storageOf(raw, env, world.id),
    ...("vectorSearch" in raw && { vectorSearch: vectorSearchOf(raw, env, world.id) }),
  };
}

const handleOf = unguarded((run: AnyFunction): Promise<string> => createFunctionHandle(run));

type Run = (target: AnyFunction, ...rest: any[]) => Promise<unknown>;

const readsOf = ({ get, query, normalizeId, system }: Args) => ({ get, query, normalizeId, system });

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
