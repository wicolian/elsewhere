// The only file that talks to Composio, which keeps people's Google tokens so that this app never sees one. Plain requests
// and not their SDK: that is 1.7 MB in the bundle, and its tools for the calendar cannot say "only if nobody changed it".
import { env } from "../_generated/server";
import { report } from "../report";

const TIMEOUT_MS = 20_000;
const CALENDAR = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const MAIL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

export type What = "calendar" | "mail";
/** A connection, and the made-up name of the account it belongs to. */
export type Link = { id: string; user: string };

/**
 * What came of asking Google for something. `status` is Google's own. `lost`: we are not let in any more. `no`: it surely
 * did not happen. `unknown`: it may have happened, and nobody told us.
 */
export type Answer = { is: "answer"; status: number; data: unknown } | { is: "lost" | "no" | "unknown" };

const authOf = (what: What) => (what === "calendar" ? env.COMPOSIO_CALENDAR_AUTH : env.COMPOSIO_GMAIL_AUTH);
export const isOn = (what: What) => !!env.COMPOSIO_API_KEY && !!authOf(what);

/** An answer, or null when there was none in time. */
async function ask(
  method: string,
  path: string,
  body?: object,
): Promise<{ status: number; data: unknown } | null> {
  const base = env.COMPOSIO_BASE_URL ?? "https://backend.composio.dev/api/v3.1";
  try {
    const response = await fetch(`${base}/${path}`, {
      method,
      headers: {
        "x-api-key": env.COMPOSIO_API_KEY ?? "",
        ...(body && { "content-type": "application/json" }),
      },
      ...(body && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Our key or our limits. What is not there any more is the caller's to judge.
    if ([400, 401, 403, 429].includes(response.status) || response.status >= 500)
      await report("composio", `http_${response.status}`);
    return { status: response.status, data: await response.json().catch(() => null) };
  } catch (error) {
    await report("composio", error);
    return null;
  }
}
const field = (data: unknown, name: string): unknown =>
  typeof data === "object" && data !== null ? (data as Record<string, unknown>)[name] : undefined;

/** A page where somebody lets us in, and the name of the connection that comes to life there. */
export async function newLink(
  what: What,
  user: string,
  back: string,
): Promise<{ url: string; id: string } | null> {
  const answer = await ask("POST", "connected_accounts/link", {
    auth_config_id: authOf(what),
    user_id: user,
    callback_url: back,
  });
  const url = field(answer?.data, "redirect_url"),
    id = field(answer?.data, "connected_account_id");
  return typeof url === "string" && typeof id === "string" ? { url, id } : null;
}

/** How far it has come. Nothing else of this answer is looked at: it has the tokens' surroundings in it. */
export async function stateOf({ id, user }: Link): Promise<"open" | "waiting" | "shut" | "unknown"> {
  const answer = await ask("GET", `connected_accounts/${encodeURIComponent(id)}`);
  if (!answer || answer.status >= 500 || answer.status === 429) return "unknown";
  const state = field(answer.data, "status"),
    owner = field(answer.data, "user_id");
  if (answer.status !== 200 || (owner !== undefined && owner !== user)) return "shut";
  return state === "ACTIVE"
    ? "open"
    : state === "FAILED" || state === "EXPIRED" || state === "REVOKED"
      ? "shut"
      : "waiting";
}

/** True once it is gone there. `revoke` also takes the permission back at Google, which ends every connection of ours to that Google account. */
export async function remove(id: string, revoke: boolean): Promise<boolean> {
  const answer = await ask(
    "DELETE",
    `connected_accounts/${encodeURIComponent(id)}?revoke_on_delete=${revoke}`,
  );
  return !!answer && (answer.status < 300 || answer.status === 404 || answer.status === 410);
}

type Extra = { name: string; value: string; type: "query" | "header" };
async function google(
  link: Link,
  method: "GET" | "PATCH" | "POST",
  endpoint: string,
  more: { body?: object; query?: Record<string, string>; headers?: Record<string, string> },
): Promise<Answer> {
  const extras = (all: Record<string, string> = {}, type: Extra["type"]): Extra[] =>
    Object.entries(all).map(([name, value]) => ({ name, value, type }));
  const answer = await ask("POST", "tools/execute/proxy", {
    connected_account_id: link.id,
    user_id: link.user,
    endpoint,
    method,
    ...(more.body && { body: more.body }),
    parameters: [...extras(more.query, "query"), ...extras(more.headers, "header")],
  });
  if (!answer || answer.status >= 500 || answer.status === 408) return { is: "unknown" };
  // Google was never asked. Either the connection is gone, or we asked for something odd, and only the first is a goodbye.
  if ([404, 410, 422].includes(answer.status))
    return { is: ["shut", "waiting"].includes(await stateOf(link)) ? "lost" : "no" };
  const status = field(answer.data, "status");
  if (answer.status !== 200 || typeof status !== "number") return { is: "no" };
  if (status === 400 || status === 429 || status >= 500) await report("google", `http_${status}`);
  if (status >= 500) return { is: "unknown" };
  // Somebody took the permission back, or never ticked the box for it.
  if (
    status === 401 ||
    (status === 403 && /insufficient|SCOPE/i.test(JSON.stringify(field(answer.data, "data") ?? "")))
  )
    return { is: "lost" };
  return { is: "answer", status, data: field(answer.data, "data") };
}

const EVENT =
  "id,etag,status,summary,location,start,end,transparency,eventType,organizer(self),attendees(email,displayName,self,responseStatus,resource),attendeesOmitted,locked,privateCopy,hangoutLink";
/** More people than this in one event are a crowd, and Google leaves them out. */
const CROWD = 10;

/** What is on between two moments, each day of a series by itself. What events say about themselves in their long text is never asked for. */
export const listEvents = (link: Link, from: number, until: number) =>
  google(link, "GET", CALENDAR, {
    query: {
      timeMin: new Date(from).toISOString(),
      timeMax: new Date(until).toISOString(),
      singleEvents: "true",
      orderBy: "startTime",
      maxAttendees: `${CROWD}`,
      maxResults: "250",
      fields: `items(${EVENT})`,
    },
  });
/** The same for whoever follows a calendar: in pages, and with Google's word for "from here on". That word and an order do not go together. */
export const readEvents = (link: Link, from: number, until: number, page: string | null) =>
  google(link, "GET", CALENDAR, {
    query: {
      timeMin: new Date(from).toISOString(),
      timeMax: new Date(until).toISOString(),
      ...FOLLOWED,
      ...(page && { pageToken: page }),
      fields: `items(${EVENT}),nextPageToken,nextSyncToken`,
    },
  });
/** Whether anything is different since then. What it is, `readEvents` says. A word that is too old is a 410. */
export const changedSince = (link: Link, since: string) =>
  google(link, "GET", CALENDAR, {
    query: { ...FOLLOWED, syncToken: since, fields: "items(id),nextPageToken,nextSyncToken" },
  });
const FOLLOWED = { singleEvents: "true", maxAttendees: `${CROWD}`, maxResults: "250" };
export const getEvent = (link: Link, id: string) =>
  google(link, "GET", `${CALENDAR}/${encodeURIComponent(id)}`, {
    query: { maxAttendees: "2", fields: EVENT },
  });
/** A new event with a name we chose, so that the same one twice is a 409 and not two. `body` has no guests in it, ever. */
export const insertEvent = (link: Link, body: { id: string; attendees?: never } & Record<string, unknown>) =>
  google(link, "POST", CALENDAR, {
    body,
    query: { sendUpdates: "none", maxAttendees: "2", fields: EVENT },
  });
/** Changes this one event, only if it still is what we think it is, and without Google writing to anybody about it. */
export const patchEvent = (link: Link, id: string, etag: string, body: object) =>
  google(link, "PATCH", `${CALENDAR}/${encodeURIComponent(id)}`, {
    body,
    headers: { "If-Match": etag },
    query: { sendUpdates: "none", maxAttendees: "2", fields: EVENT },
  });

const base64 = (text: string) => {
  let bytes = "";
  for (const byte of new TextEncoder().encode(text)) bytes += String.fromCharCode(byte);
  return btoa(bytes);
};
/** A mail in plain text, from whoever the connection belongs to. */
export function sendMail(
  link: Link,
  { to, subject, text }: { to: string; subject: string; text: string },
): Promise<Answer> {
  // Everything somebody could have written is in base64, so nobody can add a line to the top of a mail.
  const lines = base64(text.replace(/\r?\n/g, "\r\n")).replace(/.{76}/g, "$&\r\n");
  const mail = [
    `To: ${to}`,
    `Subject: =?UTF-8?B?${base64(subject)}?=`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    lines,
  ].join("\r\n");
  return google(link, "POST", MAIL, {
    body: { raw: base64(mail).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") },
  });
}
