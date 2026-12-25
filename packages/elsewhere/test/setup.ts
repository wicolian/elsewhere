import { convexTest } from "convex-test";
import { vi } from "vitest";
import { register } from "../src/test.js";
import componentSchema from "../src/component/schema.js";
import type { DataModelFromSchemaDefinition, GenericMutationCtx } from "convex/server";
import schema from "../example/convex/schema.js";
import tallySchema from "../example/convex/tally/schema.js";

type Inside = GenericMutationCtx<DataModelFromSchemaDefinition<typeof componentSchema>>;

// @ts-ignore Vitest fills this in.
export const modules: Record<string, () => Promise<unknown>> = import.meta.glob([
  "../example/convex/**/*.*s",
  "!../example/convex/tally/**",
]);
// @ts-ignore Here too.
const tally: Record<string, () => Promise<unknown>> = import.meta.glob("../example/convex/tally/**/*.ts");

export const MINUTE = 60_000;

export function start() {
  const t = convexTest(schema, modules);
  register(t);
  t.registerComponent("tally", tallySchema, tally);
  const letPass = async (times: number, ms: number) => {
    for (let n = 0; n < times; n++) {
      vi.advanceTimersByTime(ms);
      await t.finishInProgressScheduledFunctions();
    }
  };
  return {
    query: t.query,
    mutation: t.mutation,
    action: t.action,
    fetch: t.fetch,
    run: t.run,
    /** Let everything happen that is scheduled in the next hours. A world nobody comes back to is gone after a day. */
    settle: () => letPass(6, 60 * MINUTE),
    /** Only what is scheduled for right now, like cleaning up. */
    tidy: () => letPass(3, 1),
    /** Look into the component's own tables. */
    inside: <T>(look: (ctx: Inside) => Promise<T>): Promise<T> =>
      (
        t as unknown as { runInComponent: (path: string, look: (ctx: Inside) => Promise<T>) => Promise<T> }
      ).runInComponent("elsewhere", look),
  };
}
