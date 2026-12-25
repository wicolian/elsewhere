// Photon carries the texts. Its component stores what comes in, puts quick messages together, and sends what goes out.
// Here is how it is wired up, and the one thing it leaves to us: borrowing a number to text, and handing it back.
import { PhotonComponent } from "@photon-ai/convex";
import { ConvexError } from "convex/values";
import type { Infer } from "convex/values";
import { components, internal } from "./_generated/api";
import { env } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { BURST_MS } from "./limits";
import type { channel } from "./schema";
import { origins } from "./services";

export type Channel = Infer<typeof channel>;
const CHANNELS = ["whatsapp", "imessage"] as const;
export const APP: Record<Channel, string> = { whatsapp: "WhatsApp", imessage: "iMessage" };

/** The apps a day can be texted from here. None until everything is set. */
export function channels(): Channel[] {
  if (!env.PHOTON_PROJECT_ID || !env.PHOTON_API_KEY || !env.PHOTON_WEBHOOK_SECRET || !env.APP_ORIGIN)
    return [];
  const wanted = env.PHOTON_CHANNELS?.split(",").map((one) => one.trim());
  return CHANNELS.filter((one) => !wanted || wanted.includes(one));
}

/** A page of the site, for a link in a text. */
export const page = (path: string) => `${origins()[0]}${path}`;

const { inbound, outbox, pipeline } = components.photon;
/** The component keeps every message as it came, number and all. So ours comes first, and hands on nothing but the id. */
const guarded = {
  inbound: {
    enqueue: internal.inbox.arrive,
    forget: inbound.forget,
    getSpace: inbound.getSpace,
    listMessages: inbound.listMessages,
  },
  outbox,
  pipeline,
};
export const photon = new PhotonComponent(guarded, {
  onTurn: internal.inbox.turn,
  mode: "collapse",
  debounceMs: BURST_MS,
});

/** News that nobody is waiting for with a question. A later message does not take it back. */
export const say = (ctx: MutationCtx, spaceId: string, text: string) =>
  photon.sendMessage(ctx, { spaceId, content: plain(text) });
export const plain = (text: string) => ({ type: "text" as const, format: "plain" as const, text });

export type Line = { assignment: string; line: string };
type Loan = { id: string; assignedPhoneNumber: string; handle: string };

const TAKEN = ["SHARED_LINE_CAP_EXCEEDED", "SHARED_LINE_POOL_EXHAUSTED", "SHARED_LINE_HANDLE_LIMIT_REACHED"];

/** Borrow a number that this phone can text. `key` makes asking twice the same as asking once. */
export async function borrow(channel: Channel, handle: string, key: string): Promise<Line> {
  const answer = await call(channel, "", {
    method: "POST",
    headers: { "idempotency-key": key },
    body: JSON.stringify({ handle }),
  });
  if (answer.ok) return lineOf((await answer.json()) as Loan);
  const { code } = (await answer.json().catch(() => ({}))) as { code?: string };
  // Still out on loan from last time. It is the same phone, so it is the same line.
  if (code === "ASSIGNMENT_EXISTS") {
    const { assignments = [] } = (await (await call(channel, "?pageSize=200")).json()) as {
      assignments?: Loan[];
    };
    const mine = assignments.find((loan) => loan.handle === handle);
    if (mine) return lineOf(mine);
  }
  const app = APP[channel];
  if (code && TAKEN.includes(code))
    throw new ConvexError(`Every number we have on ${app} is taken right now. Try again in an hour.`);
  if (answer.status === 422)
    throw new ConvexError(`${app} does not know that number. Look at it once more, country code and all.`);
  // Never what was sent: there is a phone number in it.
  console.error(`Photon would not lend a line on ${app}: ${answer.status} ${code ?? ""}`);
  throw new ConvexError(`${app} does not answer right now. Try again in a minute.`);
}

/** Give a line back, so that somebody else can have it. Asking twice does no harm. */
export async function handBack(channel: Channel, assignment: string) {
  const answer = await call(channel, `/${assignment}`, { method: "DELETE" });
  if (!answer.ok && answer.status !== 404) throw new Error(`Photon kept the line: ${answer.status}`);
}

const lineOf = ({ id, assignedPhoneNumber }: Loan): Line => ({ assignment: id, line: assignedPhoneNumber });

function call(
  channel: Channel,
  path: string,
  how: { method?: string; headers?: object; body?: string } = {},
) {
  const base = env.PHOTON_BASE_URL ?? "https://api.photon.codes";
  return fetch(`${base}/v1/projects/${env.PHOTON_PROJECT_ID}/platforms/${channel}/assignments${path}`, {
    ...how,
    headers: {
      authorization: `Bearer ${env.PHOTON_API_KEY}`,
      "content-type": "application/json",
      "photon-version": "2026-07-01",
      ...how.headers,
    },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => new Response(null, { status: 504 }));
}
