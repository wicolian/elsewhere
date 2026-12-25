import type { OptimisticLocalStore, OptimisticUpdate } from "convex/browser";
import type { ReactMutation } from "convex/react";
import type { FunctionReference } from "convex/server";
import { isClosed, type OnScreen } from "../closed.js";

export type Args = Record<string, unknown>;

/** What a query is asked in a world. A `world` the caller names wins over the nearest one. */
export const askIn = (world: string | null, args: Args = {}): Args =>
  world === null || args.world !== undefined
    ? args
    : { ...args, world: { onScreen: world } satisfies OnScreen };

export const actIn = (world: string, args: Args = {}): Args => ({ ...args, world: args.world ?? world });

export function mutationIn<Mutation extends FunctionReference<"mutation">>(
  world: string,
  mutation: ReactMutation<Mutation>,
): ReactMutation<Mutation> {
  const run = mutation as unknown as ReactMutation<FunctionReference<"mutation">>;
  const inWorld = (args?: Args) => run(actIn(world, args));
  /** An optimistic update written for reality must touch this world's queries, and not the real ones. */
  const withOptimisticUpdate = (update: OptimisticUpdate<any>) =>
    mutationIn(
      world,
      run.withOptimisticUpdate((store, args) => update(storeIn(world, store), args)),
    );
  return Object.assign(inWorld, { withOptimisticUpdate }) as unknown as ReactMutation<Mutation>;
}

const storeIn = (world: string, store: OptimisticLocalStore): OptimisticLocalStore => ({
  getQuery: (query, ...[args]) => {
    const value = store.getQuery(query as FunctionReference<"query">, askIn(world, args));
    return isClosed(value) ? undefined : value;
  },
  setQuery: (query, args, value) =>
    store.setQuery(query as FunctionReference<"query">, askIn(world, args), value),
  getAllQueries: (query) =>
    store
      .getAllQueries(query)
      .filter(
        ({ args, value }) => (args as { world?: OnScreen }).world?.onScreen === world && !isClosed(value),
      ),
});
