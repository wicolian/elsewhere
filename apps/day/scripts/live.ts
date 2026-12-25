// Shared by the scripts here: a client for the local Convex, and a meter that adds up what every function call read and wrote.
import { readdirSync, readFileSync } from "node:fs";
import { ConvexClient } from "convex/browser";
import type { FunctionReference, FunctionReturnType } from "convex/server";

export const URL = process.env.CONVEX_URL ?? "http://127.0.0.1:3410";
export const client = new ConvexClient(URL);
export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Wait until a live query says what we are waiting for. */
export function until<Q extends FunctionReference<"query">>(
  query: Q,
  args: Q["_args"],
  ready: (value: FunctionReturnType<Q>) => boolean,
  ms = 60_000,
): Promise<FunctionReturnType<Q>> {
  return new Promise((done, fail) => {
    const timer = setTimeout(() => {
      stop();
      fail(new Error(`Nothing happened in ${ms / 1000} s`));
    }, ms);
    const stop = client.onUpdate(
      query,
      args,
      (value) => {
        if (!ready(value)) return;
        clearTimeout(timer);
        queueMicrotask(() => stop());
        done(value);
      },
      fail,
    );
  });
}

type Entry = {
  kind: string;
  identifier: string;
  componentPath?: string | null;
  cachedResult?: boolean;
  error?: string | null;
  executionTime?: number;
  occInfo?: unknown;
  usageStats?: Record<string, number>;
};
export type Usage = {
  calls: number;
  read: number;
  written: number;
  slowest: number;
  errors: number;
  retries: number;
};

/** Local deployments only: the key sits next to the data. */
export function adminKey(): string {
  const root = new globalThis.URL("../.convex/local", import.meta.url).pathname;
  const config = readdirSync(root, { recursive: true, encoding: "utf8" }).find((file) =>
    file.endsWith("config.json"),
  )!;
  return (JSON.parse(readFileSync(`${root}/${config}`, "utf8")) as { adminKey: string }).adminKey;
}

/** Reads the function log the way the dashboard does. */
export function meter() {
  const key = adminKey();
  const seen = new Map<string, Usage>();
  let cursor = Date.now(),
    running = true;
  const loop = (async () => {
    while (running) {
      const answer = await fetch(`${URL}/api/stream_function_logs?cursor=${cursor}`, {
        headers: { authorization: `Convex ${key}` },
      });
      if (!answer.ok) throw new Error(`The log answered ${answer.status}`);
      const { entries, newCursor } = (await answer.json()) as { entries: Entry[]; newCursor: number };
      cursor = newCursor;
      for (const entry of entries) {
        if (entry.kind !== "Completion") continue;
        const name = `${entry.componentPath ? `${entry.componentPath}/` : ""}${entry.identifier}`;
        const sum = seen.get(name) ?? { calls: 0, read: 0, written: 0, slowest: 0, errors: 0, retries: 0 };
        sum.calls++;
        sum.read += entry.usageStats?.databaseIoReadBytes ?? 0;
        sum.written += entry.usageStats?.databaseIoWriteBytes ?? 0;
        sum.slowest = Math.max(sum.slowest, (entry.executionTime ?? 0) * 1000);
        if (entry.error) sum.errors++;
        if (entry.occInfo) {
          sum.retries++;
          if (process.env.SHOW_RETRIES) console.log("          retry", name, JSON.stringify(entry.occInfo));
        }
        seen.set(name, sum);
      }
    }
  })().catch((error) => {
    if (running) console.error("The meter stopped:", error);
  });
  return {
    /** What has been used since the last time this was asked. */
    take(): Map<string, Usage> {
      const copy = new Map(seen);
      seen.clear();
      return copy;
    },
    stop() {
      running = false;
      return loop;
    },
  };
}

/** What is in a table, the way the dashboard reads it. A component has tables of its own. */
export async function rowsIn(table: string, component?: string): Promise<object[]> {
  const ask = async <T>(path: string, args: object, componentId?: string) => {
    const answer = await fetch(`${URL}/api/query`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Convex ${adminKey()}` },
      body: JSON.stringify({ path, format: "json", args, ...(componentId && { componentId }) }),
    });
    const { status, value, errorMessage } = (await answer.json()) as {
      status: string;
      value: T;
      errorMessage?: string;
    };
    if (status !== "success") throw new Error(errorMessage);
    return value;
  };
  const id =
    component &&
    (await ask<{ id: string; name: string | null }[]>("_system/frontend/components:list", {})).find(
      ({ name }) => name === component,
    )!.id;
  return (
    await ask<{ page: object[] }>(
      "_system/cli/tableData",
      { table, order: "desc", paginationOpts: { numItems: 500, cursor: null } },
      id,
    )
  ).page;
}
