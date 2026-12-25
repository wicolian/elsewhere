import type {
  ArgsArrayForOptionalValidator,
  ArgsArrayToObject,
  DefaultArgsForOptionalValidator,
  DefaultFunctionArgs,
  FunctionArgs,
  FunctionReference,
  FunctionVisibility,
  GenericActionCtx,
  GenericDatabaseReader,
  GenericDataModel,
  GenericMutationCtx,
  GenericQueryCtx,
  RegisteredAction,
  RegisteredMutation,
  RegisteredQuery,
  ReturnValueForOptionalValidator,
} from "convex/server";
import type { PropertyValidators, Validator } from "convex/values";
import type { WorldId, WorldInfo } from "./types.js";

// What a wrapped function finds on ctx

type InAnyWorld = {
  /** The real time in reality, the world's own time in a world. */
  now: () => number;
  /** The world this call runs in, or null in reality. */
  world: WorldInfo | null;
};
type WithReal<DataModel extends GenericDataModel> = InAnyWorld & {
  /**
   * The real rows as they are now, to read only. A world shows everything as it was when it opened, and what must not be
   * old or made up belongs here: who may do this, and what is left of a budget.
   */
  real: GenericDatabaseReader<DataModel>;
};
type Schedulable = FunctionReference<"mutation" | "action", "public" | "internal">;
type WithEffect = InAnyWorld & {
  /**
   * Do something in the outside world: send a text, refund a card. In reality `run` is scheduled at once with `payload`
   * as its arguments. In a world it is held, and goes out once if the world merges. `label` is a sentence a person can
   * read before they agree to it.
   */
  effect: <Run extends Schedulable>(
    kind: string,
    effect: { label: string; payload: FunctionArgs<Run>; run: Run },
  ) => Promise<void>;
};

export type QueryCtx<DataModel extends GenericDataModel> = GenericQueryCtx<DataModel> & WithReal<DataModel>;
export type MutationCtx<DataModel extends GenericDataModel> = GenericMutationCtx<DataModel> &
  WithReal<DataModel> &
  WithEffect;
export type ActionCtx<DataModel extends GenericDataModel> = GenericActionCtx<DataModel> & WithEffect;

// The builders: Convex's own, plus the ctx above and the optional `world` argument

/** A function with arguments can also be told which world to run in, unless `world` already means something to it. */
type WithWorld<Args extends DefaultFunctionArgs> = [Args] extends [Record<string, never>]
  ? Args
  : "world" extends keyof Args
    ? Args
    : Args & { world?: WorldId };

type Registered<
  Type,
  Visibility extends FunctionVisibility,
  Args extends DefaultFunctionArgs,
  Returns,
> = Type extends "query"
  ? RegisteredQuery<Visibility, Args, Returns>
  : Type extends "mutation"
    ? RegisteredMutation<Visibility, Args, Returns>
    : RegisteredAction<Visibility, Args, Returns>;

type AnyArgs = PropertyValidators | Validator<any, "required", any> | void;

export type Builder<
  Type extends "query" | "mutation" | "action",
  Ctx,
  Visibility extends FunctionVisibility,
> = <
  ArgsValidator extends AnyArgs,
  ReturnsValidator extends AnyArgs,
  ReturnValue extends ReturnValueForOptionalValidator<ReturnsValidator> = any,
  OneOrZeroArgs extends ArgsArrayForOptionalValidator<ArgsValidator> =
    DefaultArgsForOptionalValidator<ArgsValidator>,
>(
  definition:
    | {
        args?: ArgsValidator;
        returns?: ReturnsValidator;
        handler: (ctx: Ctx, ...args: OneOrZeroArgs) => ReturnValue;
      }
    | ((ctx: Ctx, ...args: OneOrZeroArgs) => ReturnValue),
) => Registered<Type, Visibility, WithWorld<ArgsArrayToObject<OneOrZeroArgs>>, ReturnValue>;
