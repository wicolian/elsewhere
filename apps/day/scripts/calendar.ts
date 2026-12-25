// Somebody's calendar in, the new day back out and a message by mail, on a real Convex with a pretend Google behind it.
//   node scripts/fake-composio.ts, npx convex dev with the variables below set, then: node scripts/calendar.ts
//   COMPOSIO_BASE_URL=http://127.0.0.1:3413/api/v3.1 COMPOSIO_API_KEY=pretend-key COMPOSIO_CALENDAR_AUTH=ac_calendar COMPOSIO_GMAIL_AUTH=ac_mail
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";
import { adminKey, URL as CONVEX, wait } from "./live.ts";

const PRETEND = process.env.PRETEND ?? "http://127.0.0.1:3413",
  HERE = "http://localhost:5273";
const me = new ConvexHttpClient(CONVEX);
// The key of a local deployment may speak for anybody. Nobody has to sign in for a rehearsal.
(me as unknown as { setAdminAuth(key: string, who: object): void }).setAdminAuth(adminKey(), {
  issuer: "https://rehearsal.example",
  subject: `rehearsal-${Date.now()}`,
});

const began = Date.now();
const say = (text: string) =>
  console.log(`${((Date.now() - began) / 1000).toFixed(1).padStart(5)} s  ${text}`);
const behind = async (path = "", body?: object) =>
  (await (
    await fetch(`${PRETEND}/behind${path}`, body ? { method: "POST", body: JSON.stringify(body) } : {})
  ).json()) as {
    connections: { status: string }[];
    mails: { raw: string }[];
    patches: { id: string; tellsPeople: boolean }[];
    events: { id: string; summary?: string; transparency?: string; start: { dateTime?: string } }[];
  };
function check(is: boolean, what: string) {
  if (!is) throw new Error(`Not so: ${what}`);
  say(`  yes: ${what}`);
}

/** To Google's page and back, the way a browser goes. */
async function connect(what: "calendar" | "mail") {
  const { url } = await me.action(api.calendar.connect, { what, back: `${HERE}/new` });
  const back = new URL((await fetch(url, { redirect: "manual" })).headers.get("location")!);
  say(`back from Google at ${back.origin}${back.pathname}`);
  await me.action(api.calendar.arrived, { proof: back.searchParams.get("arrived")! });
  check((await me.query(api.calendar.state, {}))?.[what] === "connected", `the ${what} is connected`);
}

/** Tomorrow in Berlin, whatever the clocks do there. */
const zone = "Europe/Berlin",
  noon = new Date(Date.now() + 86_400_000);
const date = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(noon);
const offset =
  new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" })
    .formatToParts(noon)
    .find(({ type }) => type === "timeZoneName")!
    .value.slice(3) || "+00:00";
const midnight = Date.parse(`${date}T00:00:00${offset}`);

await connect("calendar");
await behind("/fill", { midnight, zone });
const { day, left, offers } = await me.action(api.calendar.bring, { midnight, zone });
say(
  `brought ${date}: ${(await me.query(api.days.view, { day })).day.things.map(({ title }) => title).join(", ")}`,
);
for (const one of left) say(`  left out: ${one}`);
const pitch = async () => (await behind()).events.find(({ id }) => id === "pitch")!;
const due = async () => (await me.query(api.calendar.due, { day }))!;

await me.mutation(api.levers.move, { day, thing: "big-pitch", start: 900 });
await me.mutation(api.levers.later, { day, thing: "standup" });
for (const { says } of (await due()).changes) say(`  due: ${says}`);
await behind("/silent", {});
say("now Google does one change and never says so");
const first = await me.action(api.calendar.write, { day });
say(`wrote ${first.written}. ${first.left.join(" ")}`);
const twice = await Promise.all([1, 2].map(() => me.action(api.calendar.write, { day })));
say(`pressed twice: wrote ${twice.map(({ written }) => written).join(" and ")}`);
check(
  Date.parse((await pitch()).start.dateTime!) === midnight + 15 * 3_600_000,
  "the pitch is at 3 pm in Berlin",
);
check((await behind()).patches.length === 2, "each event was changed once");
check(
  (await behind()).patches.every(({ tellsPeople }) => !tellsPeople),
  "Google told nobody",
);
check((await due()).changes.length === 0, "nothing is due any more");
await me.action(api.calendar.putBack, { day });
check(
  Date.parse((await pitch()).start.dateTime!) === midnight + 11.5 * 3_600_000,
  "the pitch is back at 11:30",
);
check((await due()).written === 0, "nothing of ours is left");

await connect("mail");
const jo = offers.find(({ name }) => name === "Jo")!;
await me.mutation(api.account.savePerson, { ...jo, role: "adult" });
await me.mutation(api.letters.byMail, { day, on: true });
await me.mutation(api.levers.add, {
  day,
  title: "Pick up the prize",
  place: "stage",
  start: 780,
  minutes: 60,
});
const ask = await me.mutation(api.ask.start, { day });
let plans = await me.query(api.ask.view, { ask });
while (plans.state === "working") {
  await wait(300);
  plans = await me.query(api.ask.view, { ask });
}
const plan = plans.agents.find(({ letters }) => letters.some(({ to }) => to === "jo"));
if (!plan) throw new Error("No plan has a message for Jo.");
say(`keep ${plan.name}`);
await me.mutation(api.ask.keep, { world: plan.world });
const mailOf = async () =>
  (await me.query(api.days.view, { day })).letters.find(({ to, state }) => to === "jo" && state === "sent")
    ?.mail;
for (let i = 0; i < 50 && (await mailOf()) !== "sent"; i++) await wait(200);
check(
  (await mailOf()) === "sent" && (await behind()).mails.length === 1,
  "one mail has gone to Jo, and nobody else",
);
for (const { says } of (await due()).waiting) say(`  waits: ${says}`);
for (const { says } of (await due()).byHand) say(`  by hand: ${says}`);

await me.mutation(api.account.remove, {});
for (let i = 0; i < 50 && (await behind()).connections.length; i++) await wait(200);
check((await behind()).connections.length === 0, "closing the account has deleted both connections");
check(
  (await me.query(api.account.days, {})).length === 0 &&
    (await me.query(api.account.people, {})).length === 0,
  "and every day and every person with them",
);
