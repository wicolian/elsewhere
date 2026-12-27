// What breaks in the browser, and how long eight plans take, for Sentry. Off without `VITE_SENTRY_DSN`. Their package is
// fetched once there is something to tell and the page is up, so nobody waits for it and most people never load it.
// What leaves is made here from nothing, piece by piece: the kind of error, the line of our code, the sort of page.
import { ConvexError } from "convex/values";

const PAGES = [
  "",
  "demo",
  "day",
  "new",
  "calendar",
  "connect",
  "r",
  "toy.html",
  "days",
  "sign-in",
  "callback",
  "privacy",
  "docs",
];
/** Somebody whose page breaks in a loop is one piece of news, not a thousand. */
const AT_MOST = 10;

type Sentry = typeof import("@sentry/react");
let sentry: Promise<Pick<Sentry, "captureException" | "startInactiveSpan">> | null = null;
let told = 0;
let since: Date | null = null;

/** Listen for what nobody caught. Call it once, before anything is drawn. */
export function watch() {
  if (!import.meta.env.VITE_SENTRY_DSN) return;
  window.addEventListener("error", ({ error }) => broke(error));
  window.addEventListener("unhandledrejection", ({ reason }) => broke(reason));
}

/** Somebody asked for a new day. */
export function asked() {
  since = new Date();
}
/** All eight are done. Says how long it took, once for each time somebody asked. */
export function ready() {
  const [startTime, end] = [since, new Date()];
  since = null;
  if (startTime)
    tell(({ startInactiveSpan }) =>
      startInactiveSpan({ name: "asked for eight to eight ready", op: "day.ask", startTime }).end(end),
    );
}

/** Something broke. For what a page catches itself, too. */
export function broke(error: unknown) {
  // A refusal is an answer, and other people's scripts throw nothing we can read.
  if (error instanceof Error && !(error instanceof ConvexError) && told++ < AT_MOST)
    tell(({ captureException }) => captureException(error));
}

function tell(what: (to: Awaited<NonNullable<typeof sentry>>) => void) {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (dsn) (sentry ??= load(dsn)).then(what).catch(() => {});
}

async function load(dsn: string) {
  if (document.readyState !== "complete")
    await new Promise((done) => window.addEventListener("load", done, { once: true }));
  const {
    BrowserClient,
    captureException,
    defaultStackParser,
    getCurrentScope,
    makeFetchTransport,
    startInactiveSpan,
  } = await import("@sentry/react");
  const client = new BrowserClient({
    dsn,
    transport: makeFetchTransport,
    stackParser: defaultStackParser,
    // None of theirs: no clicks, no addresses, no recording.
    integrations: [],
    tracesSampleRate: 1,
    sendClientReports: false,
    // Left out, each of these means yes.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    },
    beforeSend: ({ event_id, timestamp, platform, level, sdk, exception }) => ({
      ...{ type: undefined, event_id, timestamp, platform, level, sdk },
      tags: { page: page() },
      exception: {
        values: exception?.values?.map(({ type = "", stacktrace }) => ({
          type: /^\w{1,40}$/.test(type) ? type : "Error",
          stacktrace: { frames: stacktrace?.frames?.flatMap(ourLine) },
        })),
      },
    }),
    beforeSendSpan: (span) => ({ ...span, attributes: { "sentry.op": "day.ask" } }),
  });
  getCurrentScope().setClient(client);
  client.init();
  return { captureException, startInactiveSpan };
}

/** Which sort of page, and never its address: that may hold the key to a day. */
function page() {
  const first = location.pathname.split("/")[1]!;
  return PAGES.includes(first) ? `/${first}` : "other";
}

function ourLine({
  filename = "",
  function: name,
  lineno,
  colno,
}: {
  filename?: string;
  function?: string;
  lineno?: number;
  colno?: number;
}) {
  const file = /\/(?:assets|src)\/[\w./-]+\.(?:js|tsx?)/.exec(filename)?.[0];
  return file ? [{ filename: file, function: name, lineno, colno, in_app: true }] : [];
}
