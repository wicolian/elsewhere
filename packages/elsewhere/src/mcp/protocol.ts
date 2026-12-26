// The Model Context Protocol over Streamable HTTP, as far as a server with nothing but tools needs it.
//
// Since 2026-07-28 it has no sessions: every request says which version it speaks and stands on its own. Many programs
// still begin with a handshake, as versions up to 2025-11-25 did. We answer both, and a session is nothing we need: the
// address already says who is there. https://modelcontextprotocol.io/specification/2026-07-28

const MODERN = "2026-07-28";
const EARLIER = ["2025-11-25", "2025-06-18"];
const SPOKEN = [MODERN, ...EARLIER];
const META = "io.modelcontextprotocol/";
/** The tools are the same until the app is deployed again. */
const FRESH_MS = 5 * 60_000;

export type Said = { text: string; isError?: boolean };
export type Server = {
  name: string;
  /** For the model: what this place is. */
  instructions: string;
  tools: object[];
  has: (tool: string) => boolean;
  /** Before anything is answered. `client` is what the program calls itself, if it said so. */
  arrive: (client: string | null) => Promise<void>;
  call: (tool: string, args: unknown) => Promise<Said>;
};

/** An error of the protocol itself, which goes to the program and not to the model. */
export class Wrong extends Error {
  constructor(
    readonly status: number,
    readonly code: number,
    message: string,
    readonly data?: unknown,
  ) {
    super(message);
  }
}
const INVALID = -32600,
  NO_METHOD = -32601,
  BAD_PARAMS = -32602,
  MISMATCH = -32020,
  VERSION = -32022;

type Id = string | number;
type Params = Record<string, unknown>;

export async function serve(
  request: Request,
  { origins, chars }: { origins: string[]; chars: number },
  serverOf: () => Promise<Server>,
): Promise<Response> {
  let id: Id | undefined;
  try {
    const origin = request.headers.get("origin");
    // A page in somebody's browser has no business here.
    if (origin !== null && !origins.includes(origin)) throw new Wrong(403, INVALID, "Not from this page.");
    const message = await messageOf(request, chars);
    if (isId(message.id)) id = message.id;
    const { method, params = {} } = message;
    if (message.jsonrpc !== "2.0" || typeof method !== "string" || !isObject(params))
      throw new Wrong(400, INVALID, "This is no JSON-RPC 2.0 request.");
    if (!("id" in message)) return new Response(null, { status: 202 });
    if (id === undefined) throw new Wrong(400, INVALID, "The id of a request is a text or a whole number.");

    const { isModern, client } = speaks(request.headers, method, params);
    const server = await serverOf();
    const info = { name: server.name, version: "1" };
    const about = { capabilities: { tools: {} }, instructions: server.instructions };
    const done = (result: object, isKept = false) =>
      json(200, {
        ...{ jsonrpc: "2.0", id },
        result: isModern
          ? {
              ...{ resultType: "complete", ...result, _meta: { [`${META}serverInfo`]: info } },
              ...(isKept && { ttlMs: FRESH_MS, cacheScope: "private" }),
            }
          : result,
      });

    if (method === "initialize" && !isModern) {
      await server.arrive(client);
      const asked = params.protocolVersion as string;
      const protocolVersion = EARLIER.includes(asked) ? asked : EARLIER[0];
      return done({ protocolVersion, serverInfo: info, ...about });
    }
    if (method === "ping" && !isModern) return done({});
    if (method === "server/discover" && isModern) {
      await server.arrive(client);
      return done({ supportedVersions: SPOKEN, ...about }, true);
    }
    if (method === "tools/list") {
      await server.arrive(client);
      return done({ tools: server.tools }, true);
    }
    if (method === "tools/call") {
      const { name, arguments: args = {} } = params;
      if (typeof name !== "string" || !server.has(name))
        throw new Wrong(200, BAD_PARAMS, `Unknown tool: ${String(name).slice(0, 80)}`);
      await server.arrive(client);
      const { text, isError = false } = await server.call(name, args);
      return done({ content: [{ type: "text", text }], isError });
    }
    throw new Wrong(isModern ? 404 : 200, NO_METHOD, `Method not found: ${method.slice(0, 80)}`);
  } catch (error) {
    if (!(error instanceof Wrong)) console.error("An agent got no answer.", error);
    const { status, code, message, data } =
      error instanceof Wrong ? error : new Wrong(500, -32603, "Something is wrong on our side. Try again.");
    const said = { code, message, ...(data !== undefined && { data }) };
    return json(status, { jsonrpc: "2.0", ...(id !== undefined && { id }), error: said });
  }
}

async function messageOf(request: Request, chars: number): Promise<Params> {
  // A form or a plain text is what a foreign page can send without asking the browser.
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? ""))
    throw new Wrong(415, INVALID, "Send application/json.");
  const tooMuch = new Wrong(
    413,
    INVALID,
    `That is too much at once. A request has at most ${chars} letters.`,
  );
  if (Number(request.headers.get("content-length")) > chars * 4) throw tooMuch;
  const body = await request.text();
  if (body.length > chars) throw tooMuch;
  let message: unknown;
  try {
    message = JSON.parse(body);
  } catch {
    throw new Wrong(400, -32700, "This is no JSON.");
  }
  if (!isObject(message)) throw new Wrong(400, INVALID, "Send one request at a time.");
  return message;
}

/**
 * Which version this request is in, and whether its headers say the same as its body. Whoever stands in between may have
 * looked at nothing but the headers.
 */
function speaks(
  headers: Headers,
  method: string,
  params: Params,
): { isModern: boolean; client: string | null } {
  const header = headers.get("mcp-protocol-version");
  const meta = isObject(params._meta) ? params._meta : {};
  const version = meta[`${META}protocolVersion`];
  if (version === undefined && header !== MODERN) {
    if (header !== null && !EARLIER.includes(header)) throw unsupported(header);
    return { isModern: false, client: nameOf(params.clientInfo) };
  }
  if (typeof version !== "string" || !isObject(meta[`${META}clientCapabilities`]))
    throw new Wrong(400, BAD_PARAMS, `_meta needs ${META}protocolVersion and ${META}clientCapabilities.`);
  const same = (name: string, there: string | null, here: unknown) => {
    if (there !== here)
      throw new Wrong(400, MISMATCH, `Header mismatch: ${name} is not what the body says, or it is missing.`);
  };
  same("MCP-Protocol-Version", header, version);
  if (version !== MODERN) throw unsupported(version);
  same("Mcp-Method", headers.get("mcp-method"), method);
  if (method === "tools/call") same("Mcp-Name", decoded(headers.get("mcp-name")), params.name);
  return { isModern: true, client: nameOf(meta[`${META}clientInfo`]) };
}
const unsupported = (requested: string) =>
  new Wrong(400, VERSION, "Unsupported protocol version", { supported: SPOKEN, requested });

/** A name with other letters than a header can hold comes as `=?base64?...?=`. */
function decoded(header: string | null): string | null {
  const [, coded] = /^=\?base64\?(.*)\?=$/.exec(header ?? "") ?? [];
  if (coded === undefined) return header;
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(coded), (letter) => letter.charCodeAt(0)));
  } catch {
    return null;
  }
}

/** Shown to a person, so it is short and on one line. */
function nameOf(info: unknown): string | null {
  const name = isObject(info) ? (info.title ?? info.name) : null;
  if (typeof name !== "string") return null;
  return (
    name
      .replace(/[\p{C}\s]+/gu, " ")
      .trim()
      .slice(0, 60) || null
  );
}

const isId = (id: unknown): id is Id => typeof id === "string" || Number.isInteger(id);
const isObject = (value: unknown): value is Params =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
