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
    calls: {
      answeredDifferently: FunctionReference<
        "mutation",
        "internal",
        { world: string },
        Array<{ id: string; label: string; now: any; was: any }>,
        Name
      >;
      call: FunctionReference<
        "mutation",
        "internal",
        { label: string; payload: any; run: string; world: string },
        any,
        Name
      >;
    };
    files: {
      forget: FunctionReference<
        "mutation",
        "internal",
        { files: Array<string> },
        null,
        Name
      >;
      stored: FunctionReference<
        "mutation",
        "internal",
        { file: string; world: string },
        null,
        Name
      >;
      unwanted: FunctionReference<"query", "internal", {}, Array<string>, Name>;
    };
    held: {
      end: FunctionReference<
        "mutation",
        "internal",
        { kind: "cancel" | "file"; ticket: string; world: string },
        null,
        Name
      >;
      hold: FunctionReference<
        "mutation",
        "internal",
        {
          answer?: any;
          at: number;
          ended?:
            | { kind: "success" }
            | { kind: "canceled" }
            | { error: string; kind: "failed" };
          inherited: boolean;
          kind: string;
          label: string;
          name?: string;
          payload: any;
          run: string | null;
          state: "due" | "held" | "done";
          ticket: string | null;
          world: string;
        },
        null,
        Name
      >;
      known: FunctionReference<
        "query",
        "internal",
        { ticket?: string; world: string },
        Array<{
          answer?: any;
          at: number;
          ended?:
            | { kind: "success" }
            | { kind: "canceled" }
            | { error: string; kind: "failed" };
          id: string;
          inherited: boolean;
          kind: string;
          label: string;
          madeAt: number;
          name?: string;
          payload: any;
          run: string | null;
          state: "due" | "held" | "done";
          ticket: string | null;
        }>,
        Name
      >;
      list: FunctionReference<
        "query",
        "internal",
        { world: string },
        Array<{
          answer?: any;
          at: number;
          ended?:
            | { kind: "success" }
            | { kind: "canceled" }
            | { error: string; kind: "failed" };
          id: string;
          inherited: boolean;
          kind: string;
          label: string;
          madeAt: number;
          name?: string;
          payload: any;
          run: string | null;
          state: "due" | "held" | "done";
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
          answer?: any;
          at: number;
          ended?:
            | { kind: "success" }
            | { kind: "canceled" }
            | { error: string; kind: "failed" };
          id: string;
          inherited: boolean;
          kind: string;
          label: string;
          madeAt: number;
          name?: string;
          payload: any;
          run: string | null;
          state: "due" | "held" | "done";
          ticket: string | null;
        } | null,
        Name
      >;
      nothing: FunctionReference<"mutation", "internal", {}, null, Name>;
      run: FunctionReference<
        "mutation",
        "internal",
        { id: string },
        boolean,
        Name
      >;
    };
    reads: {
      key: FunctionReference<
        "query",
        "internal",
        { world: string },
        string | null,
        Name
      >;
      list: FunctionReference<
        "query",
        "internal",
        { world: string },
        Array<Array<any>>,
        Name
      >;
      note: FunctionReference<
        "mutation",
        "internal",
        { reads: Array<any>; world: string },
        null,
        Name
      >;
    };
    rows: {
      changes: FunctionReference<
        "query",
        "internal",
        {
          asFound?: boolean;
          only?: { ids: Array<string> } | { field: string; value?: any };
          table: string;
          world: string;
        },
        Array<Array<{ doc: any; id: string }>>,
        Name
      >;
      own: FunctionReference<
        "query",
        "internal",
        { world: string },
        Array<
          Array<{
            base: any;
            doc: any;
            id: string;
            madeAt: number;
            read: boolean;
            table: string;
          }>
        >,
        Name
      >;
      rebase: FunctionReference<
        "mutation",
        "internal",
        {
          rows: Array<{
            base: any;
            doc: any;
            id: string;
            read: boolean;
            table: string;
          }>;
          world: string;
        },
        null,
        Name
      >;
      rememberReal: FunctionReference<
        "mutation",
        "internal",
        {
          rows: Array<{
            before: any;
            id: string;
            places: Array<{ field: string; value?: any }>;
            table: string;
          }>;
        },
        null,
        Name
      >;
      watched: FunctionReference<"query", "internal", {}, boolean, Name>;
      write: FunctionReference<
        "mutation",
        "internal",
        {
          rows: Array<{
            base: any;
            doc: any;
            id: string;
            read: boolean;
            table: string;
          }>;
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
        { litter: boolean },
        Name
      >;
      get: FunctionReference<
        "query",
        "internal",
        { id: string },
        {
          asOf: number;
          checkReads?: boolean;
          clock: number;
          expiresAt: number;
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
          asOf: number;
          checkReads?: boolean;
          clock: number;
          expiresAt: number;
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
          checkReads?: boolean;
          clock?: number;
          filedBy: Array<string>;
          from: string | null;
          kind: "decision" | "dream";
          meta: any;
          name: string;
          ttl: number;
        },
        { id: string; litter: boolean },
        Name
      >;
      refresh: FunctionReference<
        "mutation",
        "internal",
        { filedBy: Array<string>; id: string },
        null,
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
