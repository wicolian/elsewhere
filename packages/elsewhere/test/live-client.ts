import type { ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import type { start } from "./setup.js";

type Query = FunctionReference<"query">;
type Watched = {
  query: Query;
  args: object;
  answer?: { value: unknown } | { error: unknown };
  listeners: Set<() => void>;
};

/** Just enough of Convex's browser client for its hooks: when something is written, every query answers again, together. */
export function liveClient(t: ReturnType<typeof start>) {
  const watched = new Map<string, Watched>();
  const failures: unknown[] = [];
  const ask = async (one: Watched) => {
    one.answer = await t.query(one.query, one.args as never).then(
      (value) => ({ value }),
      (error: unknown) => (failures.push(error), { error }),
    );
  };
  const refresh = async (some: Watched[]) => {
    for (const one of some) await ask(one);
    for (const one of some) for (const tell of one.listeners) tell();
  };
  const client = {
    query: t.query,
    mutation: t.mutation,
    watchQuery(query: Query, args: object = {}) {
      const key = getFunctionName(query) + JSON.stringify(args);
      const one = watched.get(key) ?? { query, args, listeners: new Set<() => void>() };
      if (!watched.has(key)) {
        watched.set(key, one);
        void refresh([one]);
      }
      return {
        onUpdate: (tell: () => void) => (one.listeners.add(tell), () => void one.listeners.delete(tell)),
        journal: () => undefined,
        localQueryResult() {
          if (one.answer && "error" in one.answer) throw one.answer.error;
          return one.answer?.value;
        },
      };
    },
  };
  return {
    client: client as unknown as ConvexReactClient,
    /** Queries that threw on the server, each of them a line in the log. */
    failures,
    /** Run the queries that are still on the screen once more. */
    update: () => refresh([...watched.values()].filter(({ listeners }) => listeners.size > 0)),
  };
}
