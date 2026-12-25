import { AsyncLocalStorage } from "node:async_hooks";
import { notHere } from "../errors.js";
import { isObject } from "../ids.js";

// Nothing may leave a world by accident. In a query or a mutation nothing can, but an action may call anybody.
//
// So `fetch` is ours, and in Node also what other libraries call with. It looks who is asking: one process can serve an
// action in a world and one in reality at the same moment, and only the first is held back.

/** A call to the outside. A connection that is not HTTP has the method "CONNECT" and an address like `tcp://host:5432`. */
export type Outgoing = { url: URL; method: string };

const rule = new AsyncLocalStorage<((call: Outgoing) => void) | undefined>();

const nothing = () => false;

/** Run an action of a world, in which only those calls go out that may. */
export async function keepInside<T>(
  may: (call: Outgoing) => boolean = nothing,
  run: () => Promise<T>,
): Promise<T> {
  guard();
  let refused: Error | undefined;
  const check = (call: Outgoing) => {
    if (["data:", "blob:"].includes(call.url.protocol) || isForToken(call) || may(call)) return;
    refused = notHere(
      `The call to ${call.url.host} would happen for real`,
      'Put it in a function of its own and hand that to ctx.effect, so it happens if this world merges. Or say which calls may go out: createElsewhere(components.elsewhere, schema, { allow: { fetch: ({ method }) => method === "GET" } }).',
    );
    throw refused;
  };
  try {
    return await rule.run(check, run);
  } catch (error) {
    // The library that made the call may have made "Connection error" of it, and that helps nobody.
    throw refused ?? error;
  }
}

/** `getServiceToken` in Node: Convex asks its own server for a key. That tells nobody anything, and using the key is a call of its own. */
const isForToken = ({ url: { origin, pathname } }: Outgoing) =>
  pathname === "/api/actions/create_service_token" && origin === globalThis.process?.env.CONVEX_CLOUD_URL;

/** The same functions, for our own use: in Node, Convex itself goes over the network when we call one. */
export function unguarded<T>(part: T): T {
  if (typeof part === "function")
    return ((...args: unknown[]) => rule.run(undefined, () => part(...args))) as T;
  if (!isObject(part)) return part;
  return Object.fromEntries(Object.entries(part).map(([key, inner]) => [key, unguarded(inner)])) as T;
}

/** Ask the world this call comes from, if it comes from one. What an allowed call does on its way is allowed too. */
function leave<T>(call: () => Outgoing, go: () => T): T {
  const check = rule.getStore();
  if (!check) return go();
  check(call());
  return rule.run(undefined, go);
}

const ours = new WeakSet<typeof fetch>();
let isNodeGuarded = false;

/** Stand at the door. Again before every action of a world, because somebody else may have replaced `fetch`. */
export function guard() {
  const real = globalThis.fetch;
  if (typeof real === "function" && !ours.has(real)) {
    globalThis.fetch = async (to, init) =>
      leave(
        () => callOfFetch(to, init),
        () => real(to, init),
      );
    ours.add(globalThis.fetch);
  }
  if (!isNodeGuarded) guardNode();
  isNodeGuarded = true;
}

function callOfFetch(to: Parameters<typeof fetch>[0], init?: RequestInit): Outgoing {
  const request = typeof to === "object" && "url" in to ? to : undefined;
  return outgoing(request?.url ?? String(to), init?.method ?? request?.method);
}

const outgoing = (url: string | URL, method = "GET"): Outgoing => ({
  url: new URL(url),
  method: method.toUpperCase(),
});

type Functions = Record<string, (...args: any[]) => unknown>;
type Address = { protocol?: string; hostname?: string; host?: string; port?: number | string; path?: string };

function guardNode() {
  const node = globalThis.process?.getBuiltinModule as ((name: string) => unknown) | undefined;
  if (!node) return; // Convex's own runtime has `fetch` and nothing else
  for (const name of ["http", "https"]) {
    const module = node(name) as Functions;
    for (const way of ["request", "get"]) {
      const real = module[way]!;
      module[way] = (...args) =>
        leave(
          () => callOfRequest(name, args),
          () => real(...args),
        );
    }
  }
  const socket = (node("net") as { Socket: { prototype: Functions } }).Socket.prototype;
  const connect = socket.connect!;
  socket.connect = function (...args) {
    return leave(
      () => callOfSocket(args),
      () => connect.apply(this, args),
    );
  };
  (node("module") as Functions).syncBuiltinESMExports!();
}

/** `request(url, options)` or `request(options)`. */
function callOfRequest(name: string, [to, more]: unknown[]): Outgoing {
  const options = (isObject(to) ? to : isObject(more) ? more : {}) as Address & { method?: string };
  if (!isObject(to)) return outgoing(String(to), options.method);
  const { protocol = `${name}:`, host = "localhost", hostname = host, port, path = "/" } = options;
  return outgoing(`${protocol}//${hostOf(hostname, port)}${path}`, options.method);
}

/** `connect(options)`, `connect(port, host)` or `connect(path)`, or those as one list when Node calls it itself. */
function callOfSocket(args: unknown[]): Outgoing {
  const [to, host] = (Array.isArray(args[0]) ? args[0] : args) as [Address | string | number, unknown];
  const at: Address = isObject(to)
    ? to
    : Number(to) >= 0
      ? { port: to as number, host: typeof host === "string" ? host : undefined }
      : { path: String(to) };
  const url = at.path ? `unix://${at.path}` : `tcp://${hostOf(at.host ?? "localhost", at.port)}`;
  return outgoing(url, "CONNECT");
}

const hostOf = (host: string, port?: number | string) =>
  `${host.includes(":") && !host.startsWith("[") ? `[${host}]` : host}${port ? `:${port}` : ""}`;
