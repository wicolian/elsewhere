// @vitest-environment edge-runtime
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { GONE } from "../access";
import { GLANCE_MS } from "../limits";
import { meaningOf } from "./meaning";
import { app, HOUR, ME, MORNING, refusal } from "../test.setup";
import type { App } from "../test.setup";

const NUMBER = "+447700900123";
const SECRET = btoa("only for this test, thirty-two bytes");
let a: App;
/** What the phone has got to read, the lines that are out on loan, and whether Photon answers. */
let read: string[], lent: Set<string>, isUp: boolean;

beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  vi.stubEnv("PHOTON_PROJECT_ID", "pho_prj_test");
  vi.stubEnv("PHOTON_API_KEY", "test");
  vi.stubEnv("PHOTON_WEBHOOK_SECRET", `whsec_${SECRET}`);
  vi.stubEnv("APP_ORIGIN", "https://day.test");
  vi.stubGlobal("fetch", photon);
  [a, read, lent, isUp] = [app(), [], new Set(), true];
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function photon(...asked: ConstructorParameters<typeof Request>): Promise<Response> {
  if (!isUp) return new Response(null, { status: 503 });
  const request = new Request(...asked);
  const last = new URL(request.url).pathname.split("/").at(-1)!;
  if (request.method === "DELETE") return new Response(null, { status: lent.delete(last) ? 200 : 404 });
  if (last === "assignments") {
    const id = `sla_${lent.size + 1}`;
    lent.add(id);
    return Response.json({ id, assignedPhoneNumber: "+15550100001", handle: NUMBER });
  }
  const { content } = JSON.parse((await request.text()) || "{}") as {
    content?: { type: string; text: string };
  };
  if (last === "messages" && content?.type === "text") read.push(content.text);
  return Response.json({ id: crypto.randomUUID(), status: "accepted", content }, { status: 202 });
}

/** Deliver a text the way Photon does, and wait for what comes back to the phone. */
async function text(words: string, { id = crypto.randomUUID() as string, at = Date.now() } = {}) {
  const before = read.length;
  const object = {
    ...{
      id,
      platform: "whatsapp",
      status: "received",
      content: { type: "text", format: "plain", text: words },
    },
    sentBy: { id: "usr_me", handle: NUMBER, kind: "user" },
    receivedBy: { id: "usr_line", handle: "+15550100001", kind: "agent" },
    space: { id: "spc_me", kind: "direct" },
    timestamps: { receivedAt: new Date(at).toISOString() },
  };
  const body = JSON.stringify({ apiVersion: "2026-07-01", type: "message.received", data: { object } });
  const [delivery, seconds] = [`evt_${crypto.randomUUID()}`, String(Math.floor(Date.now() / 1000))];
  const bytes = Uint8Array.from(atob(SECRET), (letter) => letter.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${delivery}.${seconds}.${body}`),
  );
  const { status } = await a.t.fetch("/photon/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "webhook-id": delivery,
      "webhook-timestamp": seconds,
      "webhook-signature": `v1,${btoa(String.fromCharCode(...new Uint8Array(signed)))}`,
    },
    body,
  });
  expect(status).toBeLessThan(300);
  await a.pass(10_000);
  return read.slice(before);
}

/** A day of your own that a fever would break. */
async function family() {
  const day = await a.t.mutation(api.days.start, { visitor: ME, midnight: MORNING - 8 * HOUR });
  const words = "Standup at 9. Lunch with Sam at 1. Pick up Leo from school at 3.";
  await a.t.mutation(api.words.read.intoDay, { day, visitor: ME, text: words });
  await a.pass(1_000);
  return day;
}

async function link(day: Id<"days">) {
  await a.t.action(api.phone.pairing.pair, { day, visitor: ME, channel: "whatsapp", number: NUMBER });
  const waiting = await a.t.query(api.phone.pairing.link, { day, visitor: ME });
  return await text(waiting?.state === "waiting" ? waiting.words : "");
}

const wrong = async (day: Id<"days">) => (await a.view(day)).day.wrong;
const isKept = async (day: Id<"days">) => (await a.view(day)).letters.length > 0;
/** Every row of ours, as one string to look for a number in. */
const everything = () =>
  a.t.run(async (ctx) =>
    JSON.stringify([await ctx.db.query("phones").collect(), await ctx.db.query("texts").collect()]),
  );

test("a phone speaks for the one day it was linked to last", async () => {
  const [first, second] = [await family(), await family()];
  await link(first);
  await text("Leo has a fever");
  expect([await wrong(first), await wrong(second)]).toEqual(["Leo has a fever.", null]);

  await link(second);
  const [offer] = await text("Leo has a fever");
  await text("1", { at: Date.now() + GLANCE_MS });
  expect(offer).toMatch(/^1\. /m);
  expect([await isKept(first), await isKept(second)]).toEqual([false, true]);
});

test("the link in a text shows the day, changes nothing, and is over when the phone is unlinked", async () => {
  const day = await family();
  await link(day);
  const [said] = await text("day");
  const share = /share=(\w+)/.exec(said!)![1]!;
  expect((await a.view(day, { share })).day.things).toHaveLength(3);
  expect(await refusal(a.t.mutation(api.shocks.tell, { day, share, text: "Lunch is off" }))).toBe(
    "Only the person whose day this is can change it.",
  );
  await text("stop");
  expect(await refusal(a.view(day, { share }))).toBe(GONE);
});

test("a number sent before the days it would pick from keeps none of them, and trouble delivered twice is one trouble", async () => {
  const day = await family();
  await link(day);
  const early = Date.now();
  await text("Leo has a fever", { id: "msg_twice" });
  expect(await text("1", { at: early })).toEqual([
    "Those are new days. Have a look first, then send the number again.",
  ]);
  expect(await isKept(day)).toBe(false);

  expect(await text("Leo has a fever", { id: "msg_twice" })).toEqual([]);
  expect((await text("1"))[0]).toMatch(/^Kept\. /);
});

test("unlinking deletes the number at once, and the borrowed line goes back even if Photon was down", async () => {
  const day = await family();
  await link(day);
  expect(await everything()).toContain(NUMBER);
  isUp = false;
  await a.t.mutation(api.phone.pairing.unlink, { day, visitor: ME });
  expect(await everything()).not.toContain(NUMBER);
  // Longer than we wait for the goodbye to go out.
  await a.pass(7 * 60_000, 3_000);
  expect(lent.size).toBe(1);

  isUp = true;
  vi.advanceTimersByTime(HOUR);
  await a.t.mutation(internal.phone.phones.tidy, {});
  await a.pass(10_000);
  expect(lent.size).toBe(0);
  expect(await everything()).toBe("[[],[]]");
});

test("a day nobody in it can save is never offered as one that works, until somebody else can help", async () => {
  const day = await a.t.mutation(api.days.start, { visitor: ME, midnight: MORNING - 8 * HOUR });
  await a.t.mutation(api.words.read.intoDay, {
    day,
    visitor: ME,
    text: "Standup at 9. Pick up Leo from school at 3.",
  });
  await a.pass(1_000);
  await link(day);

  const [nothing] = await text("I have a fever");
  expect(nothing).toMatch(/no day that works.*you can't pick up Leo.*Who could help\?/s);
  expect(nothing).not.toMatch(/still do/);
  expect((await text("1"))[0]).not.toMatch(/Kept/);
  expect((await a.view(day)).letters).toEqual([]);

  expect((await text("Lunch with Sam at 1"))[0]).toMatch(/days still do/);
  expect((await text("1"))[0]).toMatch(/^Kept\. Your day works again\./);
  const { things, people } = (await a.view(day)).day;
  const sam = people.find(({ name }) => name === "Sam")!.key;
  expect(things.find(({ title }) => title.includes("Leo"))!.doer).toBe(sam);
});

test("words that break nothing are answered with what they did to the day", async () => {
  await link(await family());
  expect(await text("Lunch is moved to 12")).toEqual([
    "Lunch with Sam is at noon now. Your day still works.",
  ]);
  expect(await text("Coffee with Ana at 5")).toEqual(["Coffee with Ana is at 5 pm. Your day still works."]);
});

test("only a number is a number: no one is nobody, and not the first plan", () => {
  expect(meaningOf("No one")).toEqual({ is: "trouble", text: "No one" });
  expect(meaningOf("No. 3 please")).toEqual({ is: "number", number: 3 });
  expect(meaningOf("Keep plan two")).toEqual({ is: "number", number: 2 });
});
