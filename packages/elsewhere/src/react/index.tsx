import {
  useAction as useConvexAction,
  useMutation as useConvexMutation,
  usePaginatedQuery as useConvexPaginatedQuery,
  useQuery as useConvexQuery,
  type OptionalRestArgsOrSkip,
  type PaginatedQueryArgs,
  type PaginatedQueryReference,
  type ReactAction,
  type ReactMutation,
  type UsePaginatedQueryReturnType,
} from "convex/react";
import type { OptimisticLocalStore, OptimisticUpdate } from "convex/browser";
import type { FunctionReference, FunctionReturnType } from "convex/server";
import { createContext, useContext, useMemo, type ReactNode } from "react";

type WorldId = string | null;
type Args = Record<string, unknown>;

const Nearest = createContext<WorldId>(null);

/** Everything inside shows this world. `null` is reality. */
export function World({ id, children }: { id: WorldId; children?: ReactNode }) {
  return <Nearest.Provider value={id}>{children}</Nearest.Provider>;
}

/** The id of the world this part of the screen shows, or null in reality. */
export const useWorld = (): WorldId => useContext(Nearest);

/** A `world` the caller names wins over the nearest one. */
const withWorld = (world: WorldId, args: Args = {}): Args => (world === null || args.world !== undefined ? args : { ...args, world });

export function useQuery<Query extends FunctionReference<"query">>(
  query: Query,
  ...[args]: OptionalRestArgsOrSkip<Query>
): FunctionReturnType<Query> | undefined {
  const world = useWorld();
  return useConvexQuery(query as FunctionReference<"query">, args === "skip" ? args : withWorld(world, args));
}

export function usePaginatedQuery<Query extends PaginatedQueryReference>(
  query: Query,
  args: PaginatedQueryArgs<Query> | "skip",
  options: { initialNumItems: number },
): UsePaginatedQueryReturnType<Query> {
  const world = useWorld();
  return useConvexPaginatedQuery(query, args === "skip" ? args : (withWorld(world, args) as typeof args), options);
}

export function useMutation<Mutation extends FunctionReference<"mutation">>(mutation: Mutation): ReactMutation<Mutation> {
  const world = useWorld();
  const run = useConvexMutation(mutation);
  return useMemo(() => (world === null ? run : mutationIn(world, run)), [world, run]);
}

export function useAction<Action extends FunctionReference<"action">>(action: Action): ReactAction<Action> {
  const world = useWorld();
  const run = useConvexAction(action) as (args?: Args) => Promise<unknown>;
  return useMemo(() => (args?: Args) => run(withWorld(world, args)), [world, run]) as ReactAction<Action>;
}

function mutationIn<Mutation extends FunctionReference<"mutation">>(
  world: string,
  mutation: ReactMutation<Mutation>,
): ReactMutation<Mutation> {
  const run = mutation as unknown as ReactMutation<FunctionReference<"mutation">>;
  const inWorld = (args?: Args) => run(withWorld(world, args));
  /** An optimistic update written for reality must touch this world's queries, and not the real ones. */
  const withOptimisticUpdate = (update: OptimisticUpdate<any>) =>
    mutationIn(world, run.withOptimisticUpdate((store, args) => update(storeIn(world, store), args)));
  return Object.assign(inWorld, { withOptimisticUpdate }) as unknown as ReactMutation<Mutation>;
}

const storeIn = (world: string, store: OptimisticLocalStore): OptimisticLocalStore => ({
  getQuery: (query, ...[args]) => store.getQuery(query as FunctionReference<"query">, withWorld(world, args)),
  setQuery: (query, args, value) => store.setQuery(query as FunctionReference<"query">, withWorld(world, args), value),
  getAllQueries: (query) => store.getAllQueries(query).filter(({ args }) => (args as Args).world === world),
});
