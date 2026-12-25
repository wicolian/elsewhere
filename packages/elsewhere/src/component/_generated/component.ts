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
    held: {
      cancel: FunctionReference<
        "mutation",
        "internal",
        { ticket: string; world: string },
        null,
        Name
      >;
      hold: FunctionReference<
        "mutation",
        "internal",
        {
          at: number;
          due: boolean;
          inherited: boolean;
          kind: string;
          label: string;
          payload: any;
          run: string | null;
          ticket: string | null;
          world: string;
        },
        null,
        Name
      >;
      list: FunctionReference<
        "query",
        "internal",
        { world: string },
        Array<{
          at: number;
          due: boolean;
          id: string;
          inherited: boolean;
          kind: string;
          label: string;
          payload: any;
          run: string | null;
          ticket: string | null;
        }>,
        Name
      >;
      move: FunctionReference<
        "mutation",
        "internal",
        { from: string; to: string },
        number,
        Name
      >;
      next: FunctionReference<
        "mutation",
        "internal",
        { to: number; world: string },
        {
          at: number;
          due: boolean;
          id: string;
          inherited: boolean;
          kind: string;
          label: string;
          payload: any;
          run: string | null;
          ticket: string | null;
        } | null,
        Name
      >;
    };
    rows: {
      changes: FunctionReference<
        "query",
        "internal",
        { table: string; world: string },
        Array<{ doc: any; id: string }>,
        Name
      >;
      own: FunctionReference<
        "query",
        "internal",
        { world: string },
        Array<{ base: any; doc: any; id: string; table: string }>,
        Name
      >;
      rememberReal: FunctionReference<
        "mutation",
        "internal",
        { rows: Array<{ before: any; id: string; table: string }> },
        null,
        Name
      >;
      watched: FunctionReference<"query", "internal", {}, boolean, Name>;
      write: FunctionReference<
        "mutation",
        "internal",
        {
          rows: Array<{ base: any; doc: any; id: string; table: string }>;
          world: string;
        },
        null,
        Name
      >;
    };
    worlds: {
      close: FunctionReference<
        "mutation",
        "internal",
        { id: string; state: "merged" | "discarded" },
        null,
        Name
      >;
      get: FunctionReference<
        "query",
        "internal",
        { id: string },
        {
          clock: number;
          id: string;
          kind: "decision" | "dream";
          meta: any;
          name: string;
          openedAt: number;
          parent: string | null;
          state: "open" | "merged" | "discarded";
        } | null,
        Name
      >;
      list: FunctionReference<
        "query",
        "internal",
        {
          limit?: number;
          parent?: string | null;
          state?: "open" | "merged" | "discarded";
        },
        Array<{
          clock: number;
          id: string;
          kind: "decision" | "dream";
          meta: any;
          name: string;
          openedAt: number;
          parent: string | null;
          state: "open" | "merged" | "discarded";
        }>,
        Name
      >;
      open: FunctionReference<
        "mutation",
        "internal",
        {
          clock?: number;
          from: string | null;
          kind: "decision" | "dream";
          meta: any;
          name: string;
        },
        string,
        Name
      >;
      setClock: FunctionReference<
        "mutation",
        "internal",
        { clock: number; id: string },
        null,
        Name
      >;
    };
  };
