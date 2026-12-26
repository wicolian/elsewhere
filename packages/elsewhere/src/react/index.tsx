import {
  useAction as useConvexAction,
  useConvex as useConvexClient,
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
import type { FunctionReference, FunctionReturnType } from "convex/server";
import { useMemo } from "react";
import { isClosed } from "../closed.js";
import { actIn, askIn, clientIn, mutationIn, type Args, type Client } from "./arguments.js";
import { useAnswer, useWorld } from "./world.js";

export type { Client } from "./arguments.js";
export { useWorld, World } from "./world.js";

// Convex's own hooks, for the nearest <World>. Outside of one they are exactly Convex's.

export function useQuery<Query extends FunctionReference<"query">>(
  query: Query,
  ...[args]: OptionalRestArgsOrSkip<Query>
): FunctionReturnType<Query> | undefined {
  const world = useWorld();
  const answer = useConvexQuery(
    query as FunctionReference<"query">,
    args === "skip" ? args : askIn(world, args),
  );
  return useAnswer(answer, isClosed(answer));
}

export function usePaginatedQuery<Query extends PaginatedQueryReference>(
  query: Query,
  args: PaginatedQueryArgs<Query> | "skip",
  options: { initialNumItems: number },
): UsePaginatedQueryReturnType<Query> {
  const world = useWorld();
  const answer = useConvexPaginatedQuery(
    query,
    args === "skip" ? args : (askIn(world, args) as typeof args),
    options,
  );
  return useAnswer(answer, answer.results.some(isClosed)) ?? { ...answer, results: [] };
}

export function useMutation<Mutation extends FunctionReference<"mutation">>(
  mutation: Mutation,
): ReactMutation<Mutation> {
  const world = useWorld();
  const run = useConvexMutation(mutation);
  return useMemo(() => (world === null ? run : mutationIn(world, run)), [world, run]);
}

export function useAction<Action extends FunctionReference<"action">>(action: Action): ReactAction<Action> {
  const world = useWorld();
  const run = useConvexAction(action) as (args?: Args) => Promise<unknown>;
  return useMemo(
    () => (world === null ? run : (args?: Args) => run(actIn(world, args))),
    [world, run],
  ) as ReactAction<Action>;
}

/** For a call that is no hook, like `convex.query(...)` in a click. In a world it has only what can be asked there. */
export function useConvex(): Client {
  const world = useWorld();
  const client = useConvexClient();
  return useMemo(() => (world === null ? client : clientIn(world, client)), [world, client]);
}
