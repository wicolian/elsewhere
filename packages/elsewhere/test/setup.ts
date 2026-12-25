import { convexTest } from "convex-test";
import { vi } from "vitest";
import { register } from "../src/test.js";
import componentSchema from "../src/component/schema.js";
import type { DataModelFromSchemaDefinition, GenericMutationCtx } from "convex/server";
import schema from "../example/convex/schema.js";

type Inside = GenericMutationCtx<DataModelFromSchemaDefinition<typeof componentSchema>>;

// @ts-ignore Vitest fills this in.
const modules: Record<string, () => Promise<unknown>> = import.meta.glob("../example/convex/**/*.*s");

export function start() {
  const t = convexTest(schema, modules);
  register(t);
  return {
    query: t.query,
    mutation: t.mutation,
    action: t.action,
    run: t.run,
    /** Let everything that is scheduled happen, however far away it is. */
    settle: () => t.finishAllScheduledFunctions(vi.runAllTimers),
    /** Look into the component's own tables. */
    inside: <T>(look: (ctx: Inside) => Promise<T>): Promise<T> =>
      (t as unknown as { runInComponent: (path: string, look: (ctx: Inside) => Promise<T>) => Promise<T> }).runInComponent("elsewhere", look),
  };
}
