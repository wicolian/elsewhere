import {
  actionGeneric,
  internalActionGeneric,
  internalMutationGeneric,
  internalQueryGeneric,
  mutationGeneric,
  queryGeneric,
  type DataModelFromSchemaDefinition,
  type GenericSchema,
  type SchemaDefinition,
} from "convex/server";
import { v, type PropertyValidators, type Validator } from "convex/values";
import type { ComponentApi } from "../component/_generated/component.js";
import { runIn, type AnyCtx } from "./ctx.js";
import type { ActionCtx, Builder, MutationCtx, QueryCtx } from "./types.js";
import { createWorlds } from "./worlds.js";

export { ElsewhereError, type ElsewhereCode } from "../errors.js";
export type {
  ActionCtx,
  Change,
  Clash,
  ClashKey,
  Diff,
  HeldEffect,
  MergeResult,
  MutationCtx,
  QueryCtx,
  WorldId,
  WorldInfo as World,
} from "./types.js";

/**
 * Convex's own function builders, for an app that can be copied. Use them in place of `./_generated/server`. Without a
 * `world` argument their functions behave exactly as before.
 */
export function createElsewhere<Schema extends SchemaDefinition<GenericSchema, boolean>>(
  component: ComponentApi,
  schema: Schema,
) {
  type DataModel = DataModelFromSchemaDefinition<Schema>;
  type Query<V extends "public" | "internal"> = Builder<"query", QueryCtx<DataModel>, V>;
  type Mutation<V extends "public" | "internal"> = Builder<"mutation", MutationCtx<DataModel>, V>;
  type Action<V extends "public" | "internal"> = Builder<"action", ActionCtx<DataModel>, V>;

  const env = { component, schema };

  const wrap = (kind: "query" | "mutation" | "action", build: (definition: any) => unknown) => (given: Definition | Handler) => {
    const definition = typeof given === "function" ? { handler: given } : given;
    // A function with its own `world` argument is about worlds. It runs in reality and gets the id like any other value.
    const itsOwn = declaresWorld(definition.args);
    return build({
      ...definition,
      ...(definition.args && !itsOwn && { args: withWorld(definition.args) }),
      handler: (ctx: AnyCtx, given: Record<string, unknown> = {}) => {
        const { world, ...args } = given;
        if (itsOwn || world === undefined) return runIn(kind, ctx, env, undefined, async (ctx) => definition.handler(ctx, given));
        return runIn(kind, ctx, env, world as string, async (ctx) => definition.handler(ctx, args));
      },
    });
  };

  return {
    query: wrap("query", queryGeneric) as unknown as Query<"public">,
    mutation: wrap("mutation", mutationGeneric) as unknown as Mutation<"public">,
    action: wrap("action", actionGeneric) as unknown as Action<"public">,
    internalQuery: wrap("query", internalQueryGeneric) as unknown as Query<"internal">,
    internalMutation: wrap("mutation", internalMutationGeneric) as unknown as Mutation<"internal">,
    internalAction: wrap("action", internalActionGeneric) as unknown as Action<"internal">,
    worlds: createWorlds(env),
  };
}

type Handler = (ctx: object, args: Record<string, unknown>) => unknown;
type ArgsValidator = PropertyValidators | Validator<any, "required", any>;
type Definition = { args?: ArgsValidator; returns?: unknown; handler: Handler };

const isValidator = (args: ArgsValidator): args is Validator<any, "required", any> =>
  (args as { isConvexValidator?: unknown }).isConvexValidator === true;

function declaresWorld(args: ArgsValidator | undefined): boolean {
  if (!args) return false;
  if (!isValidator(args)) return "world" in args;
  if (args.kind === "union") return args.members.some((one: Validator<any, "required", any>) => declaresWorld(one));
  return args.kind === "object" && "world" in args.fields;
}

function withWorld(args: ArgsValidator): ArgsValidator {
  const world = v.optional(v.string());
  if (!isValidator(args)) return { ...args, world };
  if (args.kind === "object") return v.object({ ...args.fields, world });
  if (args.kind === "union") return v.union(...args.members.map((one: Validator<any, "required", any>) => withWorld(one) as Validator<any, "required", any>));
  return args; // v.any() already lets it through
}
