// Which steps people reach, for PostHog. Off without `VITE_POSTHOG_KEY`. One small request for each step and none of their
// scripts: no clicks, no recording, no cookie. The number we send along is made up when the page opens and forgotten when it
// closes, so it says how far one visit got and never who it was.
const TO = import.meta.env.VITE_POSTHOG_HOST ?? "https://eu.i.posthog.com";
const visit = crypto.randomUUID();

/** The way through the app, in order. A step has a name and nothing else that somebody wrote. */
export type Step =
  | "came in"
  | "opened a sample day"
  | "typed a day"
  | "broke a day"
  | "asked for eight"
  | "saw eight"
  | "opened a plan"
  | "added a day to a calendar"
  | "changed a plan"
  | "talked to a planner"
  | "kept a plan"
  | "sent a message"
  | "answered a message"
  | "read the docs"
  | "copied the install line";

/** `about` is for our own names only, like the key of a planner or of a sample day. Never for words of a visitor. */
export function reached(step: Step, about: Record<string, string | number | boolean> = {}) {
  const key = import.meta.env.VITE_POSTHOG_KEY;
  if (!key || navigator.webdriver || navigator.doNotTrack === "1") return;
  const body = JSON.stringify({
    api_key: key,
    event: step,
    distinct_id: visit,
    properties: { ...about, phone: innerWidth < 700, $process_person_profile: false, $geoip_disable: true },
  });
  // Goes out even when this step leaves the page. Whether it arrives is no business of the visitor's.
  void fetch(`${TO}/i/v0/e/`, { method: "POST", body, keepalive: true }).catch(() => {});
}
