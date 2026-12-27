// What happens after somebody asks for eight days, for Sentry: one trace, from the button to the eight plans, over all the
// functions that have a part in it. Off without `SENTRY_TRACES`.
//
// Nobody hands a trace on from one function to the next. Its id is made out of the id of the ask, so whoever works on an ask
// knows which trace it belongs to.
//
// Whose day it is, and what is in it, stays here: names of tools, counts, times and money leave. Only with "words", which is
// for a server without visitors, and only on a sample day that we made up, does what the model reads and says go along.
import type { Client, ClientOptions, Span } from "@sentry/core";
import type { Id } from "./_generated/dataModel";

type Sentry = typeof import("@sentry/core");
export type Facts = Record<string, string | number | boolean | undefined>;
/** A piece of the work. Every part of it does nothing when tracing is off. */
export type Piece = {
  /** A piece of this one. */
  piece<T>(what: What, act: (its: Piece) => T): T;
  note(facts: Facts): void;
  /** For what only knows its times when it is over. */
  told(what: What & { from: Date; to: Date; problem?: string }): void;
  /** Whether what the model reads and says may leave. */
  withWords: boolean;
  isOn: boolean;
};
type What = { name: string; op: string; facts?: Facts };
export const OFF: Piece = {
  piece: (_what, act) => act(OFF),
  note: () => {},
  told: () => {},
  withWords: false,
  isOn: false,
};
const FLUSH_MS = 2_000,
  SEND_MS = 2_000;

type On = { S: Sentry; client: Client };
let sentry: Promise<On> | null = null;
async function load(dsn: string): Promise<On> {
  const S = await import("@sentry/core");
  // Theirs for servers wants Node, and half of this runs without it. What broke is told by `report.ts`, so this only traces.
  class Traces extends S.Client<ClientOptions> {
    constructor(options: ClientOptions) {
      super(options);
    }
    override eventFromException = () => Promise.resolve({});
    override eventFromMessage = () => Promise.resolve({});
  }
  const client = new Traces({
    dsn,
    tracesSampleRate: 1,
    environment: process.env.SENTRY_ENVIRONMENT ?? "production",
    release: process.env.SENTRY_RELEASE,
    integrations: [S.spanStreamingIntegration()],
    traceLifecycle: "stream",
    stackParser: () => [],
    transport: (options) =>
      S.createTransport(options, async ({ body }) => {
        const signal = AbortSignal.timeout(SEND_MS);
        const { status } = await fetch(options.url, {
          ...{ method: "POST", headers: options.headers, signal },
          body: body as BodyInit,
        });
        return { statusCode: status };
      }),
  });
  S.getCurrentScope().setClient(client);
  client.init();
  return { S, client };
}

/** Loads what the first trace needs, and sends nothing. See `agents/rehearsal.ts`. */
export async function wakeTrace(): Promise<void> {
  const { SENTRY_DSN: dsn, SENTRY_TRACES: how } = process.env;
  if (dsn && how) await (sentry ??= load(dsn));
}

/** One function's part in an ask. `since`: when it was asked for, if that was before this function began. */
export async function traced<T>(
  { ask, isSample, since, ...what }: What & { ask: Id<"asks">; isSample: boolean; since?: number },
  act: (its: Piece) => Promise<T>,
): Promise<T> {
  // Every call of a Node action has an environment of its own.
  const { SENTRY_DSN: dsn, SENTRY_TRACES: how } = process.env;
  if (!dsn || !how) return act(OFF);
  let on: On, traceId: string;
  try {
    [on, traceId] = await Promise.all([(sentry ??= load(dsn)), traceOf(ask)]);
  } catch {
    return act(OFF);
  }
  const { S, client } = on;
  const span = S.withScope((scope) => {
    scope.setPropagationContext({ traceId, sampleRand: 0 });
    return S.startInactiveSpan({
      ...spanOf({ ...what, from: since === undefined ? undefined : new Date(since) }),
      parentSpan: null,
    });
  });
  try {
    return await within(S, span, how === "words" && isSample, act);
  } finally {
    await client.flush(FLUSH_MS).then(undefined, () => false);
  }
}

/** 32 digits, always the same for one ask, and nothing that leads back to it. */
export async function traceOf(ask: Id<"asks">): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`ask ${ask}`));
  return [...new Uint8Array(hash)]
    .slice(0, 16)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

const spanOf = ({ name, op, facts = {}, from }: What & { from?: Date }) => ({
  ...{ name, op, attributes: facts },
  ...(from && { startTime: from }),
});

function within<T>(S: Sentry, span: Span, withWords: boolean, act: (its: Piece) => T): T {
  const its: Piece = {
    ...{ withWords, isOn: true },
    piece: (what, act) =>
      within(S, S.startInactiveSpan({ ...spanOf(what), parentSpan: span }), withWords, act),
    note: (facts) => void span.setAttributes(facts),
    told: ({ to, problem, ...what }) => {
      const one = S.startInactiveSpan({ ...spanOf(what), parentSpan: span });
      if (problem) one.setStatus({ code: 2, message: problem });
      one.end(to);
    },
  };
  // The kind of error and nothing else: the message may quote the day.
  const broke = (error: unknown): never => {
    span.setStatus({ code: 2, message: error instanceof Error ? error.name : "Error" });
    span.end();
    throw error;
  };
  let result: T;
  try {
    result = act(its);
  } catch (error) {
    return broke(error);
  }
  if (result instanceof Promise) return result.then((value: unknown) => (span.end(), value), broke) as T;
  span.end();
  return result;
}
