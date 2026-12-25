/* eslint-disable */
/**
 * Generated `ComponentApi` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";

/**
 * A utility for referencing a Convex component's exposed API.
 *
 * Useful when expecting a parameter like `components.myComponent`.
 * Usage:
 * ```ts
 * async function myFunction(ctx: QueryCtx, component: ComponentApi) {
 *   return ctx.runQuery(component.someFile.someQuery, { ...args });
 * }
 * ```
 */
export type ComponentApi<Name extends string | undefined = string | undefined> =
  {
    marks: {
      add: FunctionReference<
        "mutation",
        "internal",
        { tally: string },
        { count: number; tally: string },
        Name
      >;
      all: FunctionReference<
        "query",
        "internal",
        {},
        Array<{ count: number; id: string; name: string }>,
        Name
      >;
      begin: FunctionReference<
        "mutation",
        "internal",
        { name: string },
        string,
        Name
      >;
    };
  };
