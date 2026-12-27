// @vitest-environment node
// What Sentry hears about an ask when tracing is on: how the work went, and no word of whose day it was.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { HOW_TO_READ } from "day-rules";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import "./words/model";
import { answer } from "../scripts/fake-model";
import type { Body } from "../scripts/fake-model";
import { app, HOUR, ME, MODEL_URL, switchOnModel } from "./test.setup";
import type { App } from "./test.setup";

type Span = {
  trace_id: string;
  span_id: string;
  parent_span_id?: string;
  name: string;
  attributes: Record<string, { value: unknown }>;
};
const SECRET = "Fertility clinic with Maria";
let a: App, calls: number, sent: string[], isUp: boolean, switchOff: () => void;
beforeEach(() => {
  [a, calls, sent, isUp] = [app(), 0, [], true];
  switchOff = switchOnModel();
  vi.stubEnv("SENTRY_DSN", "https://key@o1.ingest.example/7");
  vi.stubGlobal("fetch", async (to: unknown, { body }: RequestInit) => {
    if (String(to).startsWith(MODEL_URL)) {
      calls++;
      return Response.json(answer(JSON.parse(String(body)) as Body));
    }
    if (!isUp) throw new TypeError("fetch failed");
    sent.push(typeof body === "string" ? body : new TextDecoder().decode(body as Uint8Array));
    return new Response("{}");
  });
});
afterEach(() => {
  switchOff();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function typed() {
  const day = await a.t.mutation(api.days.start, { visitor: ME, midnight: Date.now() - 8 * HOUR });
  for (const title of [SECRET, "Call the bank"])
    await a.t.mutation(api.levers.add, { day, visitor: ME, title, place: "home", start: 600, minutes: 20 });
  return day;
}
async function sample() {
  const day = await a.t.mutation(api.days.start, { visitor: ME, sample: "parent" });
  await a.t.mutation(api.shocks.sample, { day, visitor: ME, shock: "sick" });
  return day;
}
async function solved(day: Id<"days">) {
  const ask = await a.t.mutation(api.ask.start, { day, visitor: ME });
  await vi.waitFor(
    async () => expect((await a.t.query(api.ask.view, { ask, visitor: ME })).state).toBe("ready"),
    { timeout: 20_000, interval: 100 },
  );
  return ask;
}
const spans = () =>
  sent
    .flatMap((envelope) => envelope.split("\n").filter(Boolean))
    .flatMap((line) => (JSON.parse(line) as { items?: Span[] }).items ?? []);
const of = (op: string) => spans().filter(({ attributes }) => attributes["sentry.op"]?.value === op);

test("two asks are two traces, whole from the button to the eight days, with every call of the model in them", async () => {
  vi.stubEnv("SENTRY_TRACES", "on");
  await solved(await sample());
  await solved(await sample());
  // Told last, by whoever finds that the eight are done.
  await vi.waitFor(() => expect(of("day.ask")).toHaveLength(2), { timeout: 5_000 });
  await vi.waitFor(() => expect(of("gen_ai.chat")).toHaveLength(calls), { timeout: 5_000 });

  const all = spans(),
    ids = new Set(all.map((one) => one.span_id));
  expect(new Set(all.map((one) => one.trace_id))).toEqual(new Set(of("day.ask").map((one) => one.trace_id)));
  expect(new Set(all.map((one) => one.trace_id)).size).toBe(2);
  // None hangs below something that never came.
  expect(all.filter((one) => one.parent_span_id && !ids.has(one.parent_span_id))).toEqual([]);
  for (const { attributes } of of("gen_ai.chat")) {
    expect(attributes["gen_ai.usage.input_tokens"]?.value).toBeGreaterThan(0);
    expect(attributes["gen_ai.agent.name"]?.value).toBeTruthy();
  }
});

test.each(["on", "words"])("with '%s', no word of a day that somebody typed leaves", async (how) => {
  vi.stubEnv("SENTRY_TRACES", how);
  const day = await typed(),
    ask = await solved(day);
  await vi.waitFor(() => expect(of("day.ask")).toHaveLength(1), { timeout: 5_000 });
  expect(of("gen_ai.chat").length).toBeGreaterThan(0);
  expect(sent.join()).not.toMatch(/fertility|maria|bank/i);
  for (const id of [day, ask, ME]) expect(sent.join()).not.toContain(id);
});

test("what the model reads leaves only for a sample day on a server that asks for words", async () => {
  vi.stubEnv("SENTRY_TRACES", "on");
  await solved(await sample());
  await vi.waitFor(() => expect(of("day.ask")).toHaveLength(1), { timeout: 5_000 });
  expect(sent.join()).not.toContain("gen_ai.input.messages");
  vi.stubEnv("SENTRY_TRACES", "words");
  await solved(await sample());
  await vi.waitFor(() => expect(sent.join()).toContain("gen_ai.input.messages"), { timeout: 5_000 });
});

test("a day is solved while Sentry is down", async () => {
  isUp = false;
  vi.stubEnv("SENTRY_TRACES", "on");
  await solved(await sample());
});

test("nor a word of a day that is told, read and planned by a friend, when one of them fails with it in its mouth", async () => {
  // Only the first environment is seen by the functions that are no Node action.
  switchOff();
  vi.stubEnv("SENTRY_DSN", "https://key@o1.ingest.example/7");
  vi.stubEnv("SENTRY_TRACES", "words");
  for (const its of ["READER_MODEL", "SENSE_MODEL", "FRIEND_MODEL"]) vi.stubEnv(its, "pretend");
  switchOff = switchOnModel();
  const says = (what: object) =>
    Response.json({
      ...answer({ messages: [] }),
      choices: [
        { index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(what) } },
      ],
    });
  let planned = 0;
  vi.stubGlobal("fetch", async (to: unknown, { body }: RequestInit) => {
    if (!String(to).startsWith(MODEL_URL)) {
      sent.push(typeof body === "string" ? body : new TextDecoder().decode(body as Uint8Array));
      return new Response("{}");
    }
    const asked = (JSON.parse(String(body)) as Body).messages[0]!.content;
    if (asked === HOW_TO_READ)
      return says({
        ...{
          now: "8:00",
          people: ["Maria"],
          facts: [],
          away: [],
          problem: "The bank shut early.",
          plans: [],
        },
        stops: [
          { title: SECRET, start: "10:00", end: "11:00", who: "you" },
          { title: "Call the bank", start: "12:00", end: "12:20", who: "you", wrong: "The bank shut early." },
        ],
      });
    if (++planned === 2) return Response.json({ error: { message: `Cannot do ${SECRET}` } }, { status: 400 });
    return says({
      says: `Call the bank before ${SECRET}`,
      steps: [{ n: 2, do: "move", to: "9:00", says: "Call the bank at 9 am" }],
      ...{ open: null, messages: [] },
    });
  });
  const day = await a.t.mutation(api.days.start, { visitor: ME, midnight: Date.now() - 8 * HOUR });
  const text = `10 ${SECRET}, 12 call the bank but the bank shut early`;
  await a.t.mutation(api.words.read.intoDay, { day, visitor: ME, text });
  await vi.waitFor(async () => expect((await a.view(day)).reading).toBe(false), { timeout: 10_000 });
  // It is the friend who read it, and not the rules.
  expect((await a.view(day)).day.friend?.problem).toBe("The bank shut early.");
  const ask = await solved(day);
  await vi.waitFor(() => expect(of("day.ask")).toHaveLength(1), { timeout: 5_000 });
  expect(planned).toBeGreaterThanOrEqual(8);
  // How many of the eight had an answer is told, and only that.
  expect(spans().find(({ name }) => name === "eight friends think")?.attributes["day.friends"]?.value).toBe(
    8,
  );
  expect(sent.join()).not.toMatch(/fertility|maria|bank/i);
  for (const id of [day, ask, ME]) expect(sent.join()).not.toContain(id);
});
