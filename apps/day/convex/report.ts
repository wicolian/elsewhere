// What broke, for Sentry: the kind of error and where, and never a word of what it said, because that may quote a day.
// One request and not their SDK, which wants a Node process or a worker around it. Off without `SENTRY_DSN`.
import { ConvexError } from "convex/values";

const TIMEOUT_MS = 2_000;
/** Eight agents that fail together are one piece of news. */
const QUIET_MS = 60_000;
const told = new Map<string, number>();

/** Tells about one failure. Never throws, and `kind` that does not look like the name of an error is not passed on. */
export async function report(where: string, kind: unknown): Promise<void> {
  // Read here, because every call of a Node action has an environment of its own.
  const dsn = /^(https?):\/\/(\w+)@([^/]+)\/(\d+)\/?$/.exec(process.env.SENTRY_DSN ?? "");
  if (!dsn) return;
  const type = nameOf(kind),
    now = Date.now();
  if (now - (told.get(where + type) ?? 0) < QUIET_MS) return;
  told.set(where + type, now);
  const event = {
    event_id: crypto.randomUUID().replaceAll("-", ""),
    timestamp: now / 1000,
    platform: "node",
    level: "error",
    transaction: where,
    fingerprint: [where, type],
    exception: {
      values: [
        { type, value: where, ...(kind instanceof Error && { stacktrace: { frames: framesOf(kind) } }) },
      ],
    },
  };
  const [, scheme, key, host, project] = dsn;
  await fetch(`${scheme}://${host}/api/${project}/envelope/`, {
    method: "POST",
    headers: {
      "content-type": "application/x-sentry-envelope",
      "x-sentry-auth": `Sentry sentry_version=7, sentry_client=day/1, sentry_key=${key}`,
    },
    body: [{ event_id: event.event_id, sent_at: new Date(now).toISOString() }, { type: "event" }, event]
      .map((line) => JSON.stringify(line))
      .join("\n"),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {});
}

/** Do it, and hear of it when it breaks. A refusal is an answer and not a failure. */
export async function watched<Result>(where: string, act: () => Promise<Result>): Promise<Result> {
  try {
    return await act();
  } catch (error) {
    if (!(error instanceof ConvexError)) await report(where, error);
    throw error;
  }
}

const nameOf = (kind: unknown) => {
  const name = kind instanceof Error ? kind.name : kind;
  // A model's provider that says no says why with a number.
  const status =
    kind instanceof Error && "statusCode" in kind && typeof kind.statusCode === "number"
      ? `_${kind.statusCode}`
      : "";
  return (typeof name === "string" && /^\w{1,40}$/.test(name) ? name : "Error") + status;
};
/**
 * Files and lines of our own code, oldest first. The rest of a stack begins with the message. The two runtimes name a
 * file each in their own way. Convex's own package has a folder `convex` too, and what is generated begins with `_`.
 */
const framesOf = ({ stack = "" }: Error) =>
  [...stack.matchAll(/^ +at (?!.*\/node_modules\/).*\/(?:convex|user)\/((?!_)\w+(?:\/\w+)*)\.[jt]s:(\d+)/gm)]
    .map(([, file, line]) => ({ filename: `convex/${file}`, lineno: Number(line) }))
    .reverse();
