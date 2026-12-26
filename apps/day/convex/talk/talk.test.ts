// @vitest-environment node
// Talking to a planner. Mastra, the worlds and the rules are the real ones. Only the model and the voice are not.
import { letters } from "day-rules";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { app, ME, MODEL_URL, refusal, STRANGER, switchOnModel } from "../test.setup";
import type { App } from "../test.setup";

/** What the model does: levers, or words. null: it is broken, and the rules make the plans. */
let turn: ([name: string, args: object][] | string) | null;
let spoken: string[];
let a: App, switchOff: () => void;
let day: Id<"days">, mine: { world: string; visitor: string };

beforeEach(async () => {
  [turn, spoken] = [null, []];
  vi.stubEnv("ELEVENLABS_API_KEY", "voice-key");
  switchOff = switchOnModel();
  vi.stubGlobal("fetch", async (to: unknown, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { text: string };
    if (!String(to).startsWith(MODEL_URL)) {
      spoken.push(body.text);
      return new Response(new Uint8Array([1, 2, 3]));
    }
    if (turn === null) return Response.json({}, { status: 400 });
    const calls = typeof turn === "string" ? undefined : turn;
    const tool_calls = calls?.map(([name, args], i) => ({
      ...{ id: `call_${i}`, type: "function" },
      function: { name, arguments: JSON.stringify(args) },
    }));
    // It pulls once, and has nothing to add to that.
    if (calls) turn = "All done, I moved everything.";
    return Response.json({
      ...{ id: "one", object: "chat.completion", created: 0, model: "pretend" },
      choices: [
        {
          index: 0,
          finish_reason: calls ? "tool_calls" : "stop",
          message: { role: "assistant", content: calls ? null : turn, tool_calls },
        },
      ],
      usage: { prompt_tokens: 9, completion_tokens: 9, total_tokens: 18 },
    });
  });
  for (const how of ["log", "warn", "error"] as const) vi.spyOn(console, how).mockImplementation(() => {});
  a = app();
  day = await a.brokenDay();
  const ask = await a.t.mutation(api.ask.start, { day, visitor: ME });
  const { agents } = await vi.waitFor(
    async () => {
      const seen = await a.t.query(api.ask.view, { ask, visitor: ME });
      expect(seen.state).toBe("ready");
      return seen;
    },
    { timeout: 20_000, interval: 100 },
  );
  mine = { world: agents.find(({ key }) => key === "keep")!.world, visitor: ME };
}, 30_000);
afterEach(() => {
  switchOff();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const things = async (world?: string) =>
  (await a.view(day, { visitor: ME, ...(world ? { world } : {}) })).day.things;
const say = (text: string, more = {}) => a.t.action(api.talk.answer.say, { ...mine, text, ...more });

test("a planner that is talked to changes its own copy and nothing else, and one tap puts it back", async () => {
  const [real, before] = [await things(), await things(mine.world)];
  expect(await refusal(say("Lunch another day", { visitor: STRANGER }))).not.toBe("nothing was refused");

  turn = [["later", { thing: "lunch" }]];
  expect(await say("Lunch another day")).toMatchObject({
    changed: true,
    says: expect.stringMatching(/^Done\. .*lunch/i),
  });
  expect((await things(mine.world)).find(({ key }) => key === "lunch")!.state).toBe("later");
  expect(await things()).toEqual(real);

  await a.t.mutation(api.talk.desk.undo, mine);
  expect(await things(mine.world)).toEqual(before);
  expect(await refusal(a.t.mutation(api.talk.desk.undo, mine))).toMatch(/changed since then/);
});

test("what does not work is not done, and no planner says that it did it", async () => {
  const before = await things(mine.world);
  // The dentist in the middle of the big pitch.
  turn = [["move", { thing: "dentist", start: 690 }]];
  const { says, changed } = await say("Dentist at 11:30");
  expect(changed).toBe(false);
  expect(says).toMatch(/^I can’t make that work\. /);
  expect(await things(mine.world)).toEqual(before);

  turn = "Done, I moved the dentist and told Dad.";
  expect((await say("Is it all right like this?")).says).not.toMatch(/moved|told/);
});

test("an offer is only taken by its owner, and only while it works", async () => {
  const before = await things(mine.world);
  const take = (pulls: object[], more = {}) =>
    a.t.mutation(api.talk.desk.take, { ...mine, pulls: pulls as never, ...more });
  const { says, changed, offers } = await say("Dentist at 11:30");
  expect(changed).toBe(false);
  expect(says).toMatch(/the dentist is 11:30 am to 12:10 pm, and the big pitch is 11:30 am to 12:30 pm/);
  expect(offers).toHaveLength(2);

  expect(await refusal(take(offers[0]!.pulls, { visitor: STRANGER }))).not.toBe("nothing was refused");
  // A browser can send what it likes: this is the clash the planner has just refused.
  expect(await refusal(take([{ name: "move", args: { thing: "dentist", start: 690 } }]))).toMatch(/not work/);
  expect(await things(mine.world)).toEqual(before);

  for (const { pulls } of offers) {
    expect((await take(pulls)).changed).toBe(true);
    await a.t.mutation(api.talk.desk.undo, mine);
    expect(await things(mine.world)).toEqual(before);
  }
});

test("whoever wants fewer people asked gets that, whatever the model says it did", async () => {
  const asked = async () => {
    const [real, copy] = await Promise.all(
      [{}, { world: mine.world }].map((more) => a.view(day, { visitor: ME, ...more })),
    );
    return letters(real!.day, copy!.day).flatMap(({ asks, to }) => (asks ? [to] : []));
  };
  // It says that it is done, and asks one person more.
  const askMaya: typeof turn = [["hand", { thing: "standup", to: "maya" }]];
  turn = askMaya;
  expect(await say("Lunch another day, and don’t ask Maya")).toMatchObject({ changed: false });
  expect(await asked()).not.toContain("maya");

  turn = askMaya;
  expect(await say("This still asks four people. Can you ask only Dad?")).toMatchObject({
    changed: true,
    follows: "Only Dad has to say yes now.",
  });
  expect(await asked()).toEqual(["dad"]);
});

test("the rules do what they know when the model is gone", async () => {
  expect(await say("Not Dad")).toMatchObject({ changed: true });
  expect((await things(mine.world)).filter(({ doer, whose }) => doer === "dad" && whose)).toEqual([]);
});

test("two wishes in one message: each is done, or it says why not and what would work", async () => {
  const both = await say("Cancel lunch and send Leo to school");
  expect(both.changed).toBe(true);
  expect(both.says).toMatch(/lunch with dad is off today\. leo can’t go to school with a fever\./i);
  expect(both.says).not.toMatch(/done/i);
  expect((await things(mine.world)).find(({ key }) => key === "lunch")!.state).toBe("off");
  await a.t.mutation(api.talk.desk.undo, mine);

  const { says, offers } = await say("Skip lunch and move the dentist to 11:30");
  expect(says).toMatch(/lunch with dad is off today\. .*the dentist is 11:30 am/i);
  expect(offers.length).toBeGreaterThan(0);
  await a.t.mutation(api.talk.desk.take, { ...mine, pulls: offers[0]!.pulls });
  // What it did already stays done.
  expect((await things(mine.world)).find(({ key }) => key === "lunch")!.state).toBe("off");
});

test("the voice says what is on the screen, word for word", async () => {
  expect(await refusal(a.t.action(api.talk.speak.aloud, { ...mine, what: "answer" }))).toMatch(
    /nothing to say/,
  );
  turn = [["later", { thing: "lunch" }]];
  const { says } = await say("Lunch another day");
  await a.t.action(api.talk.speak.aloud, { ...mine, what: "answer" });
  expect(spoken).toEqual([says]);
});
