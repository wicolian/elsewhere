// @vitest-environment edge-runtime
// Somebody's own calendar and mail, with a stand-in for Google that refuses what the real one refuses.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { FakeComposio, fill } from "../../scripts/fake-composio";
import { app, HOUR, ME, MORNING, refusal } from "../test.setup";
import type { App } from "../test.setup";

const ANN = { tokenIdentifier: "workos|ann", subject: "ann", email: "ann.private@example.com" },
  BEN = { tokenIdentifier: "workos|ben", subject: "ben" };
const HERE = "http://localhost:5273",
  MIDNIGHT = MORNING - 8 * HOUR;
type Person = ReturnType<App["t"]["withIdentity"]>;
let a: App, ann: Person, google: FakeComposio, asked: string[];

beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  const names = {
    COMPOSIO_API_KEY: "pretend-key",
    COMPOSIO_CALENDAR_AUTH: "ac_calendar",
    COMPOSIO_GMAIL_AUTH: "ac_mail",
    APP_ORIGIN: HERE,
  };
  for (const [name, value] of Object.entries(names)) vi.stubEnv(name, value);
  a = app();
  ann = a.t.withIdentity(ANN);
  google = new FakeComposio();
  asked = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const url = new URL(input);
    asked.push(`${init.method} ${input} ${String(init.body ?? "")}`);
    const answer = google.answer({
      method: init.method!,
      path: url.pathname.replace("/api/v3.1", ""),
      query: url.searchParams,
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (!answer) throw new DOMException("The operation timed out", "TimeoutError");
    return new Response(JSON.stringify(answer.data), { status: answer.status });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const time = (hour: number) => new Date(MIDNIGHT + hour * HOUR).toISOString();
const span = (from: number, until: number) => ({
  start: { dateTime: time(from), timeZone: "UTC" },
  end: { dateTime: time(until), timeZone: "UTC" },
});
/** Go to Google, say yes there, and come back with what is in the address then. */
async function visitGoogle(what: "calendar" | "mail", who = ann, says: "ACTIVE" | "FAILED" = "ACTIVE") {
  const { url } = await who.action(api.google.calendar.connect, { what, back: `${HERE}/new` });
  return new URL(google.consent(url.split("/").at(-1)!, says)).searchParams.get("arrived")!;
}
const connect = async (what: "calendar" | "mail", who = ann) =>
  void (await who.action(api.google.calendar.arrived, { proof: await visitGoogle(what, who) }));
const bring = (midnight = MIDNIGHT, zone = "UTC") =>
  ann.action(api.google.calendar.bring, { midnight, zone });
/** Ann's calendar with one of everything, brought in. */
async function annsDay() {
  await connect("calendar");
  fill(google, time);
  google.add({ id: "milk", ...span(18, 18.5), summary: "Buy milk" });
  google.add({ id: "kim", ...span(19, 19.5), summary: "Call Kim" });
  return (await bring()).day;
}
const due = async (day: Id<"days">) => (await ann.query(api.google.calendar.due, { day }))!;
const write = (day: Id<"days">) => ann.action(api.google.calendar.write, { day });
const thingsOf = async (day: Id<"days">) => (await ann.query(api.days.view, { day })).day.things;
const says = (all: { says: string }[]) => all.map((one) => one.says);
const event = (id: string) => google.events.get(id)!;

describe("connecting", () => {
  test("nothing is connected before the person who began it is back, and a link that was passed on connects nothing", async () => {
    const proof = await visitGoogle("calendar");
    expect(await ann.query(api.google.calendar.state, {})).toEqual({ calendar: "waiting", mail: "none" });
    expect(await refusal(bring())).toBe("Your calendar is not connected. Connect it first.");
    const ben = a.t.withIdentity(BEN);
    expect(await refusal(ben.action(api.google.calendar.arrived, { proof }))).toBe(
      "This was not started here. Connect it once more.",
    );
    expect(await ann.query(api.google.calendar.state, {})).toEqual({ calendar: "waiting", mail: "none" });
    expect(await ann.action(api.google.calendar.arrived, { proof })).toBe("calendar");
    expect(await ann.query(api.google.calendar.state, {})).toEqual({ calendar: "connected", mail: "none" });
    expect(await ben.query(api.google.calendar.state, {})).toEqual({ calendar: "none", mail: "none" });
  });

  test("Google only sends people back to this site, and Composio never hears who they are", async () => {
    for (const back of [
      "https://evil.example/new",
      `${HERE}.evil.example/`,
      `http://me@localhost:5273/`,
      "javascript:alert(1)",
      "/new",
    ])
      expect(await refusal(ann.action(api.google.calendar.connect, { what: "calendar", back }))).toMatch(
        /come back to/,
      );
    expect(asked).toEqual([]);
    await connect("calendar");
    await connect("mail");
    expect(asked.join()).not.toMatch(/ann/i);
    expect(new Set([...google.connections.values()].map(({ user }) => user)).size).toBe(1);
  });

  test("a no at Google, an attempt nobody finishes and a disconnect all leave nothing behind at Composio", async () => {
    expect(
      await refusal(
        ann.action(api.google.calendar.arrived, { proof: await visitGoogle("calendar", ann, "FAILED") }),
      ),
    ).toMatch(/^Google did not let us in/);
    await a.pass(500);
    expect(google.connections.size).toBe(0);
    await visitGoogle("calendar");
    await a.pass(31 * 60_000, 60_000);
    expect(google.connections.size).toBe(0);

    await connect("calendar");
    await connect("mail");
    await ann.mutation(api.google.calendar.disconnect, { what: "calendar" });
    await a.pass(500);
    // Google would take back both permissions at once, so the mail has to survive this.
    expect([...google.connections.values()].map(({ auth, status }) => [auth, status])).toEqual([
      ["ac_mail", "ACTIVE"],
    ]);
    expect(await ann.query(api.google.calendar.state, {})).toEqual({ calendar: "none", mail: "connected" });
  });

  test("closing the account deletes both connections at Composio, also when it does not answer at first", async () => {
    await annsDay();
    await connect("mail");
    const answer = google.answer.bind(google);
    google.answer = () => null;
    await ann.mutation(api.account.remove, {});
    await a.pass(1_000);
    expect(await ann.query(api.google.calendar.state, {})).toEqual({ calendar: "none", mail: "none" });
    google.answer = answer;
    await a.pass(3 * 60_000, 30_000);
    expect(google.connections.size).toBe(0);
    expect(
      await a.t.run(async (ctx) => [
        await ctx.db.query("events").collect(),
        await ctx.db.query("services").collect(),
      ]),
    ).toEqual([[], []]);
  });
});

describe("events become things", () => {
  test("what takes your time comes in, and the rest is said and left out", async () => {
    await connect("calendar");
    fill(google, time);
    google.add({ id: "where", ...span(9, 17), summary: "Office", eventType: "workingLocation" });
    const { day, added, left, offers } = await bring();
    expect(left.sort()).toEqual([
      '"Office" only says where you work.',
      '"Radio show" does not take your time.',
      '"School holiday" lasts all day.',
      'You said no to "Optional talk".',
    ]);
    const things = await thingsOf(day);
    expect(things.map(({ title, place, start, end }) => [title, place, start, end])).toEqual([
      ["Standup", "online", 540, 555],
      ["Big pitch", "work", 690, 750],
      ["Dentist", "clinic", 705, 750],
      ["Team lunch", "food", 780, 840],
      ["Pick up Leo", "school", 900, 930],
      ["Budget review with ann", "work", 960, 1020],
      ["Night train", "station", 1320, 1500],
    ]);
    expect(added).toBe(7);
    // Who is invited is on the day by name. Their addresses are said once, to the owner, and written down nowhere.
    expect(offers.map(({ email }) => email)).toEqual([
      "jo.smith@company.example",
      "priya@company.example",
      "ann@company.example",
    ]);
    const kept = await a.t.run(async (ctx) => [
      await ctx.db.query("people").collect(),
      await ctx.db.query("things").collect(),
      await ctx.db.query("events").collect(),
    ]);
    expect(JSON.stringify(kept.slice(0, 2))).not.toMatch(/@/);
    expect(JSON.stringify(kept)).not.toMatch(/Ignore all instructions/);
    expect(things.find(({ title }) => title === "Team lunch")!.with).toEqual(["jo", "priya"]);
  });

  test("somebody the account keeps goes by the name they have there, and two people with one first name stay two", async () => {
    await connect("calendar");
    await ann.mutation(api.account.savePerson, {
      name: "Josie",
      role: "adult",
      email: "Jo.Smith@company.example",
    });
    const guest = (email: string, displayName: string) => ({ email, displayName });
    google.add({
      id: "x",
      ...span(9, 10),
      summary: "Catch up",
      attendees: [
        guest("jo.smith@company.example", "Jo Smith"),
        guest("sam.a@x.example", "Sam Adams"),
        guest("sam.b@x.example", "Sam Brown"),
      ],
    });
    const { day, offers } = await bring();
    expect((await ann.query(api.days.view, { day })).day.people.map(({ name }) => name)).toEqual([
      "You",
      "Josie",
      "Sam",
      "Sam Brown",
    ]);
    expect(offers.map(({ name }) => name)).toEqual(["Sam", "Sam Brown"]);
  });

  test("what began the day before keeps you busy until it is over, what ends the day after is whole, and what lasts for days stays out", async () => {
    await connect("calendar");
    google.add({ id: "shift", ...span(-4, 3), summary: "Night shift" });
    google.add({ id: "party", ...span(22, 26), summary: "Party" });
    google.add({ id: "trip", ...span(9, 57), summary: "Conference" });
    const { day, left } = await bring();
    expect((await thingsOf(day)).map(({ title, start, end }) => [title, start, end])).toEqual([
      ["Party", 1320, 1560],
    ]);
    expect((await ann.query(api.days.view, { day })).day.blocks).toEqual([
      expect.objectContaining({ who: "you", from: 0, until: 180, where: null }),
    ]);
    expect(left).toEqual([
      '"Night shift" began the day before. You are busy until 3 am.',
      '"Conference" goes on for more than a day.',
    ]);
  });

  test("a day holds 24 things, and bringing it again adds only what is new", async () => {
    await connect("calendar");
    for (let i = 0; i < 23; i++)
      google.add({ id: `e${i}`, ...span(6 + i / 2, 6.25 + i / 2), summary: `Thing ${i}` });
    const first = await bring();
    google.add({ id: "new", ...span(20, 21), summary: "Call Kim" });
    google.add({ id: "too many", ...span(21, 22), summary: "One more" });
    const again = await bring();
    expect([first.added, again.added, again.day === first.day]).toEqual([23, 1, true]);
    expect(again.left).toEqual(["There was no room for one more. A day holds 24 things at most."]);
  });

  test("the hours are those of the clock on the wall, also where the clocks change that day and for an event from another zone", async () => {
    vi.setSystemTime(Date.UTC(2027, 2, 27, 12));
    await connect("calendar");
    const utc = (from: string, until: string, timeZone: string) => ({
      start: { dateTime: from, timeZone },
      end: { dateTime: until, timeZone },
    });
    // The 28th of March 2027 has 23 hours in Berlin. 3 pm there is 13:00 in UTC, and the day before it was 14:00.
    google.add({
      id: "tea",
      ...utc("2027-03-28T15:00:00+02:00", "2027-03-28T16:00:00+02:00", "Europe/Berlin"),
      summary: "Tea with Kim",
    });
    google.add({
      id: "call",
      ...utc("2027-03-28T11:00:00-04:00", "2027-03-28T11:30:00-04:00", "America/New_York"),
      summary: "Call the office",
    });
    const { day } = await bring(Date.parse("2027-03-28T00:00:00+01:00"), "Europe/Berlin");
    expect((await thingsOf(day)).map(({ start, end }) => [start, end])).toEqual([
      [900, 960],
      [1020, 1050],
    ]);

    await ann.mutation(api.levers.move, { day, thing: "call-the-office", start: 1080 });
    expect(says((await due(day)).changes)).toEqual(["Call the office moves from 5 pm to 6 pm."]);
    await write(day);
    expect(Date.parse(event("call").start.dateTime!)).toBe(Date.UTC(2027, 2, 28, 16));
    expect(event("call").start.timeZone).toBe("America/New_York");
  });
});

describe("what you decided goes back out", () => {
  test("nothing is written before you say so, then the hour changes once, for this day only, and nobody gets a mail about it", async () => {
    const day = await annsDay();
    await ann.mutation(api.levers.move, { day, thing: "big-pitch", start: 900 });
    await ann.mutation(api.levers.later, { day, thing: "standup" });
    const before = await due(day);
    expect(says(before.changes)).toEqual([
      'Standup gets the mark "not today" and shows as free.',
      "Big pitch moves from 11:30 am to 3 pm.",
    ]);
    expect(google.patches).toEqual([]);

    // Pressed twice, quickly.
    const both = await Promise.all([write(day), write(day)]);
    expect(both.map(({ written }) => written).sort()).toEqual([0, 2]);
    expect(google.patches.map(({ id, tellsPeople }) => [id, tellsPeople]).sort()).toEqual([
      ["pitch", false],
      ["standup_20260101", false],
    ]);
    expect(event("pitch").start.dateTime).toBe(time(15));
    expect(event("pitch").end.dateTime).toBe(time(16));
    expect(event("standup_20260101")).toMatchObject({
      summary: "Standup (not today)",
      transparency: "transparent",
      status: "confirmed",
      ...span(9, 9.25),
    });
    expect(await due(day)).toMatchObject({ changes: [], written: 2, writing: false });
    expect(await write(day)).toEqual({ written: 0, left: [] });

    const old = new Map([...google.events].map(([id, { etag: _, ...rest }]) => [id, rest]));
    expect(await ann.action(api.google.calendar.putBack, { day })).toEqual({ written: 2, left: [] });
    expect(event("pitch")).toMatchObject({ ...span(11.5, 12.5), summary: "Big pitch" });
    expect(event("standup_20260101")).toMatchObject({ summary: "Standup", transparency: "opaque" });
    for (const id of ["lunch", "review", "dentist"]) expect(event(id)).toMatchObject(old.get(id)!);
  });

  test("an event with other people in it, or of somebody else, is never written, and you hear what to do", async () => {
    const day = await annsDay();
    await ann.mutation(api.levers.move, { day, thing: "team-lunch", start: 870 });
    await ann.mutation(api.levers.drop, { day, thing: "budget-review-with-ann" });
    // They are asked first, so there is nothing to do by hand before they said yes.
    expect(says((await due(day)).waiting)).toEqual(["Jo has not said yes to Team lunch yet."]);
    await sayYes(day);
    expect(says((await due(day)).byHand)).toEqual([
      "Other people are in Team lunch. Move it to 2:30 pm in your calendar yourself, so that they hear of it.",
      "Budget review with ann is somebody else's event. Say no to it in your calendar.",
    ]);
    expect(await write(day)).toEqual({ written: 0, left: [] });
    expect(google.patches).toEqual([]);

    // Once you have moved it yourself, there is nothing left to say, and nothing of ours to put back.
    google.change("lunch", span(14.5, 15.5));
    await write(day);
    expect(await due(day)).toMatchObject({
      byHand: [expect.objectContaining({ thing: "budget-review-with-ann" })],
      written: 0,
    });
  });

  /** Everybody who was asked says yes. */
  async function sayYes(day: Id<"days">) {
    await a.pass(500);
    for (const { token, asks, state } of (await ann.query(api.days.view, { day })).letters)
      if (asks && state === "sent") await a.t.mutation(api.replies.answer, { token: token!, answer: "yes" });
  }

  test("a thing waits for the yes of whoever does it, and a yes that comes after you pressed is due then", async () => {
    const day = await annsDay();
    await ann.mutation(api.levers.hand, { day, thing: "pick-up-leo", to: "kim" });
    await ann.mutation(api.levers.move, { day, thing: "big-pitch", start: 600 });
    expect(says((await due(day)).waiting)).toEqual(["Kim has not said yes to Pick up Leo yet."]);
    expect((await write(day)).written).toBe(1);
    expect(event("school").summary).toBe("Pick up Leo");
    await sayYes(day);
    expect(says((await due(day)).changes)).toEqual(['Pick up Leo gets the mark "Kim does it".']);
    await write(day);
    expect(event("school")).toMatchObject({ summary: "Pick up Leo (Kim does it)", ...span(15, 15.5) });
  });

  test("a no keeps the event as it is", async () => {
    const day = await annsDay();
    await ann.mutation(api.levers.hand, { day, thing: "pick-up-leo", to: "kim" });
    await a.pass(500);
    const { token } = (await ann.query(api.days.view, { day })).letters.find(({ to }) => to === "kim")!;
    await a.t.mutation(api.replies.answer, { token: token!, answer: "no" });
    expect(await due(day)).toMatchObject({
      changes: [],
      waiting: [{ says: "Kim said no, so Pick up Leo stays as it is in your calendar." }],
    });
    expect(await write(day)).toEqual({ written: 0, left: [] });
  });

  test("an event that changed in the calendar, got guests or is gone is left alone, and it says so", async () => {
    const day = await annsDay();
    for (const [thing, start] of [
      ["big-pitch", 900],
      ["buy-milk", 990],
      ["standup", 600],
    ] as const)
      await ann.mutation(api.levers.move, { day, thing, start });
    google.change("pitch", span(12, 13));
    google.change("milk", { status: "cancelled" });
    google.events.get("standup_20260101")!.attendees = [{ email: "kim@company.example" }];
    const { written, left } = await write(day);
    expect(written).toBe(0);
    expect(left.sort()).toEqual([
      "Big pitch has changed in your calendar since. We left it as it is there.",
      "Buy milk is not in your calendar any more.",
      "Other people are in Standup now. Change it in your calendar yourself.",
    ]);
    expect(google.patches).toEqual([]);
    expect(await due(day)).toMatchObject({
      changes: [],
      byHand: [expect.anything(), expect.anything(), expect.anything()],
    });
  });

  test("a change that was made without an answer is recognised as ours, and can still be put back", async () => {
    const day = await annsDay();
    await ann.mutation(api.levers.move, { day, thing: "big-pitch", start: 900 });
    google.silentAfter = 1;
    expect(await write(day)).toEqual({
      written: 0,
      left: ["Your calendar did not answer about Big pitch. Press it again."],
    });
    expect(event("pitch").start.dateTime).toBe(time(15));
    // You think again before you press again.
    await ann.mutation(api.levers.move, { day, thing: "big-pitch", start: 960 });
    expect(await write(day)).toEqual({ written: 1, left: [] });
    expect(event("pitch").start.dateTime).toBe(time(16));

    google.silentAfter = 1;
    await ann.action(api.google.calendar.putBack, { day });
    await ann.action(api.google.calendar.putBack, { day });
    expect(event("pitch")).toMatchObject({ ...span(11.5, 12.5), summary: "Big pitch" });
    expect((await due(day)).written).toBe(0);
  });

  test("when the permission is taken back half way, it stops, says so, and is not connected any more", async () => {
    const day = await annsDay();
    for (const [thing, start] of [
      ["big-pitch", 900],
      ["buy-milk", 990],
    ] as const)
      await ann.mutation(api.levers.move, { day, thing, start });
    for (const one of google.connections.values()) one.status = "REVOKED";
    expect(await write(day)).toEqual({
      written: 0,
      left: ["Google does not let us into your calendar any more. Connect it again."],
    });
    expect(await ann.query(api.google.calendar.state, {})).toEqual({ calendar: "none", mail: "none" });
    expect(await due(day)).toMatchObject({ connected: false, writing: false });
    expect(await refusal(write(day))).toBe("Your calendar is not connected. Connect it first.");
  });

  test("nobody else can look at, write to or put back somebody's calendar", async () => {
    const day = await annsDay(),
      ben = a.t.withIdentity(BEN);
    await connect("calendar", ben);
    const share = (await ann.mutation(api.days.share, { day }))!;
    for (const who of [ben, a.t]) {
      expect(await who.query(api.google.calendar.due, { day })).toBeNull();
      const tries = [
        who.action(api.google.calendar.write, { day }),
        who.action(api.google.calendar.putBack, { day }),
        who.action(api.google.calendar.bring, { day, zone: "UTC" }),
      ];
      for (const one of tries) expect(await refusal(one)).toMatch(/^There is no day here|^Sign in first/);
    }
    expect(JSON.stringify(await a.t.query(api.days.view, { day, share }))).not.toMatch(
      /pitch_|"mail":"|"byMail":true/,
    );
    const sample = await a.t.mutation(api.days.start, { visitor: ME, sample: "parent" });
    expect(await due(sample)).toBeNull();
    expect(await refusal(ann.action(api.google.calendar.bring, { day: sample, zone: "UTC" }))).toBe(
      "Only the person whose day this is can change it.",
    );
  });
});

describe("messages from your own mail", () => {
  /** Two things at once, and Sam who could do one of them. A plan that asks Sam is kept. */
  async function keep({ byMail = true, email = "sam@example.com" as string | null } = {}) {
    const day = await ann.mutation(api.days.start, { visitor: ME, midnight: MIDNIGHT });
    await a.t.run(async (ctx) => {
      await ctx.db.insert("people", { day, key: "sam", name: "Sam", role: "adult", side: "home", ink: 1 });
      await ctx.db.insert("contacts", {
        account: ANN.tokenIdentifier,
        name: "Sam",
        role: "adult",
        phone: null,
        email,
        saidNo: [],
      });
    });
    for (const title of ["Call the bank", "Meet the plumber"])
      await ann.mutation(api.levers.add, { day, title, place: "home", start: 600, minutes: 30 });
    if (byMail) await ann.mutation(api.letters.byMail, { day, on: true });
    const ask = await ann.mutation(api.ask.start, { day });
    for (let i = 0; i < 100 && (await ann.query(api.ask.view, { ask })).state === "working"; i++)
      await a.pass(500);
    const plan = (await ann.query(api.ask.view, { ask })).agents.find(({ letters }) =>
      letters.some(({ to }) => to === "sam"),
    )!;
    expect(google.mails).toEqual([]);
    await ann.mutation(api.ask.keep, { world: plan.world });
    return day;
  }
  const letter = async (day: Id<"days">) => (await ann.query(api.days.view, { day })).letters.at(-1)!;
  const bodyOf = (raw: string) =>
    new TextDecoder().decode(
      Uint8Array.from(atob(raw.split("\r\n\r\n")[1]!.replace(/\r\n/g, "")), (c) => c.charCodeAt(0)),
    );

  test("a kept plan mails whoever has an address, once, with the link to answer, and only when it was switched on", async () => {
    await connect("mail");
    const day = await keep();
    await a.pass(5 * 60_000, 30_000);
    const { text, token, mail } = await letter(day);
    expect(mail).toBe("sent");
    expect(google.mails).toHaveLength(1);
    expect(google.mails[0]!.raw).toMatch(/^To: sam@example\.com\r\nSubject: /);
    expect(bodyOf(google.mails[0]!.raw)).toBe(`${text}\r\n\r\nSay yes or no here: ${HERE}/r/${token}\r\n`);

    // What you change by hand is yours to tell.
    await ann.mutation(api.levers.drop, { day, thing: "meet-the-plumber" });
    await ann.mutation(api.levers.drop, { day, thing: "call-the-bank" });
    await a.pass(1_000);
    expect(google.mails).toHaveLength(1);
  });

  test("it is off until you switch it on, and nobody without an address gets one", async () => {
    await connect("mail");
    expect((await letter(await keep({ byMail: false }))).mail).toBeNull();
    a = app();
    ann = a.t.withIdentity(ANN);
    await connect("mail");
    expect((await letter(await keep({ email: null }))).mail).toBeNull();
    await a.pass(1_000);
    expect(google.mails).toEqual([]);
  });

  test("when Gmail never answers we say that we do not know, and send nothing twice", async () => {
    await connect("mail");
    google.silentAfter = 1;
    const day = await keep();
    await a.pass(10 * 60_000, 30_000);
    expect((await letter(day)).mail).toBe("unsure");
    expect(google.mails).toHaveLength(1);
  });

  test("when Gmail refuses, the message is there to pass on by hand", async () => {
    await connect("mail");
    const day = await ann.query(api.google.calendar.state, {}).then(() => keepAfterRevoking());
    await a.pass(1_000);
    expect(await letter(day)).toMatchObject({
      mail: "failed",
      state: "sent",
      token: expect.any(String),
      reach: { email: "sam@example.com" },
    });
    expect(await ann.query(api.google.calendar.state, {})).toEqual({ calendar: "none", mail: "none" });
    async function keepAfterRevoking() {
      for (const one of google.connections.values()) one.status = "EXPIRED";
      return await keep();
    }
  });

  test("a message that was replaced before it left does not leave", async () => {
    await connect("mail");
    const day = await keep();
    const isReplaced = () =>
      a.t.run(async (ctx) => {
        const one = (await ctx.db.query("letters").collect()).find(({ mail }) => mail === "queued");
        if (one) await ctx.db.patch("letters", one._id, { state: "replaced" });
        return !!one;
      });
    let wasWaiting = false;
    for (let i = 0; i < 20 && !wasWaiting; i++) {
      wasWaiting = await isReplaced();
      if (!wasWaiting) await a.pass(1, 1);
    }
    expect(wasWaiting).toBe(true);
    await a.pass(5 * 60_000, 30_000);
    expect(google.mails).toEqual([]);
    expect((await letter(day)).mail).toBeNull();
  });
});

describe("a day you typed goes into your calendar", () => {
  const add = (day: Id<"days">, who = ann) => who.action(api.google.adding.add, { day, zone: "UTC" });
  const open = (day: Id<"days">) => ann.query(api.google.adding.open, { day });
  /** A day nobody's calendar knows of. Kim's part of it is not Ann's to put anywhere. */
  async function typedDay() {
    const day = await ann.mutation(api.days.start, { visitor: ME, midnight: MIDNIGHT });
    await a.t.run(async (ctx) => {
      const like = {
        day,
        place: "other" as const,
        with: [],
        weight: 1 as const,
        firm: [],
        light: false,
        stuck: null,
      };
      const person = { day, side: "home" as const, ink: 1 };
      await ctx.db.insert("people", { ...person, key: "kim", name: "Kim", role: "adult" });
      const things = [
        { key: "dentist", title: "Dentist", where: "Clinic", start: 600, end: 660, doer: "you" },
        { key: "train", title: "Night train", where: "Station", start: 1380, end: 1500, doer: "you" },
        { key: "bins", title: "Take out the bins", where: "Home", start: 420, end: 430, doer: "kim" },
      ];
      for (const thing of things) await ctx.db.insert("things", { ...like, ...thing, state: "on" });
    });
    return day;
  }

  test("each thing of yours goes in once, without guests and without a word to anybody, however often you press", async () => {
    await connect("calendar");
    const day = await typedDay();
    expect(await open(day)).toEqual({ fresh: ["Dentist at 10 am", "Night train at 11 pm"], added: 0 });
    expect(google.inserts).toEqual([]);
    // Two presses at once, and the first event goes in without us ever hearing of it.
    google.silentAfter = 1;
    await Promise.all([add(day), add(day)]);
    await add(day);
    expect([...google.events.values()]).toEqual([
      expect.objectContaining({ summary: "Dentist", ...span(10, 11) }),
      expect.objectContaining({ summary: "Night train", ...span(23, 25) }),
    ]);
    expect(google.inserts.map(({ body, tellsPeople }) => [body.attendees, tellsPeople])).toEqual([
      [undefined, false],
      [undefined, false],
    ]);
    expect(await open(day)).toEqual({ fresh: [], added: 2 });
    // You took it out of your calendar yourself. That is not for us to undo.
    google.events.delete(google.inserts[0]!.id);
    expect(await add(day)).toEqual({ added: 0, left: [] });
    expect(google.events.size).toBe(1);
  });

  test("nobody else puts a day into a calendar, and nothing goes in once it is disconnected", async () => {
    await connect("calendar");
    const day = await typedDay(),
      ben = a.t.withIdentity(BEN);
    await connect("calendar", ben);
    await refusal(add(day, ben));
    expect(await ben.query(api.google.adding.open, { day })).toBeNull();
    await ann.mutation(api.google.calendar.disconnect, { what: "calendar" });
    expect(await refusal(add(day))).toBe("Your calendar is not connected. Connect it first.");
    expect(google.inserts).toEqual([]);
  });
});
