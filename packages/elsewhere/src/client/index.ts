import {
  actionGeneric,
  httpActionGeneric,
  internalActionGeneric,
  internalMutationGeneric,
  internalQueryGeneric,
  mutationGeneric,
  queryGeneric,
  type DataModelFromSchemaDefinition,
  type GenericSchema,
  type SchemaDefinition,
} from "convex/server";
import type { ComponentApi } from "../component/_generated/component.js";
import { closedAnswer, orClosed } from "../closed.js";
import { markOurs } from "../ours.js";
import { orSigned, sign } from "../signed.js";
import type { ActionCtx, Builder, MutationCtx, QueryCtx } from "./builders.js";
import { runIn } from "./ctx.js";
import { guard } from "./outside.js";
import { ReadLog } from "./reads.js";
import { mustBeOpen, whyNotOpen, type AnyCtx } from "./session.js";
import type { Allow, Env, Labels } from "./timeline.js";
import type { WorldInfo } from "./types.js";
import { declaresWorld, withWorld, type ArgsValidator, type WorldArgument } from "./world-argument.js";
import { createWorlds } from "./worlds.js";

export { ElsewhereError, type ElsewhereCode } from "../errors.js";
export type { ActionCtx, MutationCtx, QueryCtx } from "./builders.js";
export type { Outgoing } from "./outside.js";
export type { Allow, Labels } from "./timeline.js";
export type {
  Change,
  Choice,
  Clash,
  ClashKey,
  Diff,
  HeldEffect,
  MergeResult,
  Seen,
  Settle,
  WorldId,
  WorldInfo as World,
} from "./types.js";

/**
 * Convex's own function builders, for an app that can be copied. Use them in place of `./_generated/server`. Without a
 * `world` argument their functions behave exactly as before.
 *
 * `labels` names scheduled jobs for people, by function: `{ "ai:chat": (args) => "Ask the AI to answer" }`. `allow` lets
 * a world do what it refuses otherwise.
 */
export function createElsewhere<Schema extends SchemaDefinition<GenericSchema, boolean>>(
  component: ComponentApi,
  schema: Schema,
  { labels = {}, allow = {} }: { labels?: Labels; allow?: Allow } = {},
) {
  type DataModel = DataModelFromSchemaDefinition<Schema>;
  type Query<V extends "public" | "internal"> = Builder<"query", QueryCtx<DataModel>, V>;
  type Mutation<V extends "public" | "internal"> = Builder<"mutation", MutationCtx<DataModel>, V>;
  type Action<V extends "public" | "internal"> = Builder<"action", ActionCtx<DataModel>, V>;

  const env: Env = { component, schema, labels, allow };
  // Now already, for libraries that take `fetch` with them when they are set up.
  guard();

  const wrap =
    (kind: "query" | "mutation" | "action", make: (definition: any) => object) =>
    (given: Definition | Handler) => {
      const build = (definition: object) => markOurs(make(definition));
      const definition: Definition = typeof given === "function" ? { handler: given } : given;
      const { args, returns, handler, ...rest } = definition;
      if (declaresWorld(args)) {
        return build({
          ...definition,
          handler: (ctx: AnyCtx, args = {}) => runIn(kind, ctx, env, null, async (ctx) => handler(ctx, args)),
        });
      }
      return build({
        ...rest,
        ...(args && { args: withWorld(args, kind) }),
        ...(returns && { returns: orSigned(kind === "query" ? orClosed(returns) : returns) }),
        handler: async (ctx: AnyCtx, { world: asked, ...args }: { world?: WorldArgument } = {}) => {
          const run = (world: WorldInfo | null, reads?: ReadLog) =>
            runIn(kind, ctx, env, world, async (ctx) => handler(ctx, args), reads);
          if (asked === undefined) return run(null);
          const byScreen = typeof asked === "object" && "onScreen" in asked;
          const byWorld = typeof asked === "object" && "calledFrom" in asked;
          const id = byScreen ? asked.onScreen : byWorld ? asked.calledFrom : asked;
          const world = await ctx.runQuery(component.worlds.get, { id });
          if (byScreen && world?.state !== "open") return closedAnswer(args);
          const reads = world?.checkReads ? new ReadLog() : undefined;
          const answer = await run(mustBeOpen(world, id), reads);
          if (!byWorld) return answer;
          const mayKnow =
            reads && asked.key && asked.key === (await ctx.runQuery(component.reads.key, { world: id }));
          return sign(answer, mayKnow ? reads.inShort : undefined);
        },
      });
    };

  /** Runs in the world that the address names, as in `/orders?world=...`. */
  const httpAction = (handler: (ctx: ActionCtx<DataModel>, request: Request) => Promise<Response>) =>
    httpActionGeneric(async (ctx, request) => {
      const run = (world: WorldInfo | null) =>
        runIn("action", ctx as AnyCtx, env, world, (ctx) => handler(ctx as ActionCtx<DataModel>, request));
      const id = new URL(request.url).searchParams.get("world");
      if (id === null) return run(null);
      const world = await ctx.runQuery(component.worlds.get, { id });
      const error = whyNotOpen(world, id);
      return error ? new Response(error.data.message, { status: world ? 410 : 404 }) : run(world);
    });

  return {
    query: wrap("query", queryGeneric) as unknown as Query<"public">,
    mutation: wrap("mutation", mutationGeneric) as unknown as Mutation<"public">,
    action: wrap("action", actionGeneric) as unknown as Action<"public">,
    internalQuery: wrap("query", internalQueryGeneric) as unknown as Query<"internal">,
    internalMutation: wrap("mutation", internalMutationGeneric) as unknown as Mutation<"internal">,
    internalAction: wrap("action", internalActionGeneric) as unknown as Action<"internal">,
    httpAction,
    worlds: createWorlds<DataModel>(env),
  };
}

type Handler = (ctx: object, args: Record<string, unknown>) => unknown;
type Definition = { args?: ArgsValidator; returns?: ArgsValidator; handler: Handler };
