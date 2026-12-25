// A stand-in for Photon, on this machine only: it lends numbers, takes messages, and signs its webhooks the way the real
// one does. The page it serves is the phone at the other end, so the whole conversation can be had without an account.
//   node scripts/fake-photon.ts [port]    then open http://127.0.0.1:3422
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import { pathToFileURL } from "node:url";

type Loan = { id: string; platform: string; handle: string; line: string; heard: boolean; released: boolean };
/** `mine` is what the phone sent, and the others are what came back. */
export type Bubble = { mine: boolean; text: string; at: number };

/** What the local Convex is told in `npx convex env set`. Made up, and good for nothing else. */
export const PRETEND = {
  PHOTON_PROJECT_ID: "pho_prj_pretend",
  PHOTON_API_KEY: "pretend",
  PHOTON_WEBHOOK_SECRET: `whsec_${Buffer.from("a secret that only this machine knows").toString("base64")}`,
};
/** Free projects share this many lines on each platform. */
const LINES = 25;

export function startPhoton({
  port = 3422,
  hook = "http://127.0.0.1:3421/api/photon/webhook",
  lines = LINES,
} = {}) {
  const loans: Loan[] = [];
  const talks = new Map<string, Bubble[]>();
  const typing = new Map<string, number>();
  /** Everything the app has asked for, to look at afterwards. */
  const calls: string[] = [];
  /** One conversation for each phone, by a name that does not give the number away. */
  const spaceOf = (platform: string, handle: string) =>
    `spc_${createHash("sha256").update(`${platform} ${handle}`).digest("hex").slice(0, 24)}`;
  const talk = (space: string) => talks.get(space) ?? talks.set(space, []).get(space)!;
  const out = (loan: Loan) => !loan.released;

  /** Send a text from a phone. Returns what the webhook answered. The options are for behaving badly. */
  async function text(
    from: { platform: string; handle: string },
    words: string,
    odd: Odd = {},
  ): Promise<number> {
    const {
      id = `msg_${randomUUID()}`,
      at = Date.now(),
      secret = PRETEND.PHOTON_WEBHOOK_SECRET,
      content,
    } = odd;
    const space = spaceOf(from.platform, from.handle);
    const loan = loans.find(
      (one) => out(one) && one.handle === from.handle && one.platform === from.platform,
    );
    if (loan) loan.heard = true;
    if (!odd.id) talk(space).push({ mine: true, text: words, at });
    const line = loan?.line ?? "+15550100000";
    const body = JSON.stringify({
      apiVersion: "2026-07-01",
      type: "message.received",
      data: {
        object: {
          id,
          platform: from.platform,
          status: "received",
          content: content ?? { type: "text", format: "plain", text: words },
          sentBy: { id: `usr_${space}`, handle: from.handle, kind: "user" },
          receivedBy: { id: `usr_${line}`, handle: line, kind: "agent" },
          space: { id: space, kind: "direct" },
          timestamps: { receivedAt: new Date(at).toISOString() },
        },
      },
    });
    const delivery = `evt_${randomUUID()}`,
      seconds = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", Buffer.from(secret.replace("whsec_", ""), "base64"))
      .update(`${delivery}.${seconds}.${body}`)
      .digest("base64");
    const headers = {
      "content-type": "application/json",
      "webhook-id": delivery,
      "webhook-timestamp": seconds,
      "webhook-signature": `v1,${signature}`,
    };
    return (await fetch(hook, { method: "POST", headers, body })).status;
  }

  async function api(
    method: string,
    path: string,
    body: Record<string, unknown>,
  ): Promise<[number, object?]> {
    const [, platform, id] = /\/platforms\/(\w+)\/assignments(?:\/([^/?]+))?/.exec(path) ?? [];
    if (platform && method === "GET")
      return [200, { assignments: loans.filter((one) => out(one) && one.platform === platform).map(asLoan) }];
    if (platform && method === "DELETE") {
      const loan = loans.find((one) => one.id === id && out(one));
      if (!loan) return problem(404, "ASSIGNMENT_NOT_FOUND");
      loan.released = true;
      return [200, asLoan(loan)];
    }
    if (platform && method === "POST") {
      const handle = String(body.handle),
        busy = loans.filter((one) => out(one) && one.platform === platform);
      if (busy.some((one) => one.handle === handle)) return problem(409, "ASSIGNMENT_EXISTS");
      if (busy.length >= lines) return problem(409, "SHARED_LINE_CAP_EXCEEDED");
      // The same phone gets the same number again.
      const before = loans.find((one) => one.platform === platform && one.handle === handle);
      const line = before?.line ?? `+1555010${String(loans.length + 1).padStart(4, "0")}`;
      const loan: Loan = { id: `sla_${randomUUID()}`, platform, handle, line, heard: false, released: false };
      loans.push(loan);
      return [201, asLoan(loan)];
    }
    if (/\/spaces\/[^/]+\/read/.test(path)) return [204];
    if (!path.endsWith("/messages") || method !== "POST") return problem(404, "NOT_FOUND");
    const space = String(body.spaceId),
      content = body.content as { type: string; text?: string; active?: boolean };
    const loan = loans.find((one) => out(one) && spaceOf(one.platform, one.handle) === space);
    if (!loan) return problem(403, "SHARED_LINE_NOT_ASSIGNED");
    if (!loan.heard) return problem(403, "SHARED_LINE_INBOUND_REQUIRED");
    if (content.type === "typing") typing.set(space, Date.now());
    else {
      typing.delete(space);
      talk(space).push({ mine: false, text: content.text ?? "", at: Date.now() });
    }
    const now = new Date().toISOString();
    return [
      202,
      {
        id: `msg_${randomUUID()}`,
        platform: loan.platform,
        status: "accepted",
        content,
        createdAt: now,
        updatedAt: now,
      },
    ];
  }

  const server = createServer(async (request, response) => {
    const path = request.url ?? "/";
    const answer = (status: number, body?: object) =>
      response
        .writeHead(status, { "content-type": "application/json" })
        .end(body && status !== 204 ? JSON.stringify(body) : undefined);
    if (path === "/")
      return void response
        .writeHead(200, { "content-type": "text/html" })
        .end(readFileSync(new URL("fake-phone.html", import.meta.url)));
    if (path === "/phone")
      return answer(200, {
        phones: loans.filter(out).map(({ platform, handle, line }) => {
          const space = spaceOf(platform, handle);
          return {
            platform,
            handle,
            line,
            talk: talk(space),
            typing: Date.now() - (typing.get(space) ?? 0) < 20_000,
          };
        }),
      });
    const body = await read(request);
    if (path === "/phone/send")
      return answer(await text(body as { platform: string; handle: string }, String(body.text)));
    calls.push(`${request.method} ${path}`);
    if (request.headers.authorization !== `Bearer ${PRETEND.PHOTON_API_KEY}`)
      return answer(...problem(401, "UNAUTHENTICATED"));
    answer(...(await api(request.method ?? "GET", path, body)));
  });
  const ready = new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  return {
    ready,
    text,
    talk: (platform: string, handle: string) => talk(spaceOf(platform, handle)),
    loans,
    calls,
    stop: () => server.close(),
  };
}

/** Ways for a delivery to go wrong: seen before, late, signed by somebody else, or not made of words. */
type Odd = { id?: string; at?: number; secret?: string; content?: object };

const asLoan = ({ id, platform, handle, line, heard }: Loan) => {
  const now = new Date().toISOString();
  return {
    id,
    platform,
    handle,
    assignedPhoneNumber: line,
    optIn: { state: heard ? "received" : "pending" },
    projectId: PRETEND.PHOTON_PROJECT_ID,
    createdAt: now,
    updatedAt: now,
  };
};
const problem = (status: number, code: string): [number, object] => [
  status,
  { status, code, title: code, type: "about:blank" },
];

async function read(request: IncomingMessage): Promise<Record<string, unknown>> {
  let text = "";
  for await (const part of request) text += part;
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.argv[2] ?? 3422);
  await startPhoton({ port, ...(process.env.PHOTON_HOOK && { hook: process.env.PHOTON_HOOK }) }).ready;
  console.log(`The pretend Photon is here: http://127.0.0.1:${port}\nTell your local Convex, once:`);
  for (const [name, value] of Object.entries({
    ...PRETEND,
    PHOTON_BASE_URL: `http://127.0.0.1:${port}`,
    APP_ORIGIN: "http://127.0.0.1:5273",
  }))
    console.log(`  npx convex env set ${name} ${value}`);
}
