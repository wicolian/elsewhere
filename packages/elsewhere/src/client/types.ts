import type {
  ArgsArrayForOptionalValidator,
  ArgsArrayToObject,
  DefaultArgsForOptionalValidator,
  DefaultFunctionArgs,
  FunctionArgs,
  FunctionReference,
  FunctionVisibility,
  GenericActionCtx,
  GenericDataModel,
  GenericMutationCtx,
  GenericQueryCtx,
  RegisteredAction,
  RegisteredMutation,
  RegisteredQuery,
  ReturnValueForOptionalValidator,
} from "convex/server";
import type { PropertyValidators, Validator, Value } from "convex/values";

export type WorldId = string;

export type WorldInfo = {
  id: WorldId;
  name: string;
  kind: "decision" | "dream";
  parent: WorldId | null;
  state: "open" | "merged" | "discarded";
  openedAt: number;
  clock: number;
  meta: Value;
};

export type Change = {
  table: string;
  id: string;
  op: "added" | "changed" | "removed";
  /** A missing field shows as null. */
  fields: Record<string, { from: Value; to: Value }>;
  doc: Value;
};

/** `table/id/field`, or `table/id` when the whole row is in question. */
export type ClashKey = string;

export type Clash = {
  key: ClashKey;
  table: string;
  id: string;
  field: string | null;
  base: Value;
  reality: Value;
  world: Value;
  why: "both-changed" | "removed-in-reality" | "removed-in-world";
};

export type HeldEffect = { id: string; kind: string; label: string; payload: Value; at: number };

export type Diff = {
  changes: Change[];
  effects: HeldEffect[];
  counts: { added: number; changed: number; removed: number; held: number };
};

export type MergeResult =
  | {
      ok: true;
      added: number;
      changed: number;
      removed: number;
      /** Effects and jobs that went out. */
      sent: number;
      /** The id each new row and job had in the world, and the one it has now. */
      ids: Record<string, string>;
    }
  | { ok: false; clashes: Clash[] };

// What a wrapped function finds on ctx

type InAnyWorld = {
  /** The real time in reality, the world's own time in a world. */
  now: () => number;
  /** The world this call runs in, or null in reality. */
  world: Pick<WorldInfo, "id" | "name" | "kind" | "clock"> | null;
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

export type QueryCtx<DataModel extends GenericDataModel> = GenericQueryCtx<DataModel> & InAnyWorld;
export type MutationCtx<DataModel extends GenericDataModel> = GenericMutationCtx<DataModel> & WithEffect;
export type ActionCtx<DataModel extends GenericDataModel> = GenericActionCtx<DataModel> & WithEffect;

// The builders: Convex's own, plus the ctx above and the optional `world` argument

/** A function with arguments can also be told which world to run in, unless `world` already means something to it. */
type WithWorld<Args extends DefaultFunctionArgs> = [Args] extends [Record<string, never>]
  ? Args
  : "world" extends keyof Args
    ? Args
    : Args & { world?: WorldId };

type Registered<Type, Visibility extends FunctionVisibility, Args extends DefaultFunctionArgs, Returns> = Type extends "query"
  ? RegisteredQuery<Visibility, Args, Returns>
  : Type extends "mutation"
    ? RegisteredMutation<Visibility, Args, Returns>
    : RegisteredAction<Visibility, Args, Returns>;

type AnyArgs = PropertyValidators | Validator<any, "required", any> | void;

export type Builder<Type extends "query" | "mutation" | "action", Ctx, Visibility extends FunctionVisibility> = <
  ArgsValidator extends AnyArgs,
  ReturnsValidator extends AnyArgs,
  ReturnValue extends ReturnValueForOptionalValidator<ReturnsValidator> = any,
  OneOrZeroArgs extends ArgsArrayForOptionalValidator<ArgsValidator> = DefaultArgsForOptionalValidator<ArgsValidator>,
>(
  definition:
    | {
        args?: ArgsValidator;
        returns?: ReturnsValidator;
        handler: (ctx: Ctx, ...args: OneOrZeroArgs) => ReturnValue;
      }
    | ((ctx: Ctx, ...args: OneOrZeroArgs) => ReturnValue),
) => Registered<Type, Visibility, WithWorld<ArgsArrayToObject<OneOrZeroArgs>>, ReturnValue>;
