import type { OptimisticLocalStore, OptimisticUpdate } from "convex/browser";
import type { ConvexReactClient, MutationOptions, ReactMutation } from "convex/react";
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

/** What an app asks for by hand. The rest of the client, like signing in, has nothing to do with worlds. */
export type Client = Pick<ConvexReactClient, "query" | "mutation" | "action" | "watchQuery">;

/** Nobody is there to show `closed` to, so here a world that is over is an error. */
export function clientIn(world: string, client: ConvexReactClient): Client {
  const { query, mutation, action, watchQuery } = client as unknown as Record<keyof Client, Ask>;
  const ask =
    (ask: Ask): Ask =>
    (target, args, options) =>
      ask.call(client, target, actIn(world, args), options);
  return {
    query: ask(query),
    action: ask(action),
    watchQuery: ask(watchQuery),
    mutation: (target: unknown, args?: Args, options: MutationOptions<any> = {}) => {
      const { optimisticUpdate: update } = options;
      return ask(mutation)(target, args, {
        ...options,
        ...(update && {
          optimisticUpdate: (store: OptimisticLocalStore, args: any) => update(storeIn(world, store), args),
        }),
      });
    },
  } as unknown as Client;
}
type Ask = (target: unknown, args?: Args, options?: object) => unknown;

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
