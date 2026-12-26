// @vitest-environment node
// A question to a planner gets an answer. What the model says here is what it was once told to say: "Done", or nothing at all.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import { app, ME, MODEL_URL, switchOnModel } from "../test.setup";

let words: string | null, switchOff: () => void;
beforeEach(() => {
  words = null;
  switchOff = switchOnModel();
  vi.stubGlobal("fetch", async (to: unknown) => {
    if (!String(to).startsWith(MODEL_URL) || words === null) return Response.json({}, { status: 400 });
    return Response.json({
      ...{ id: "one", object: "chat.completion", created: 0, model: "pretend" },
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: words } }],
      usage: { prompt_tokens: 9, completion_tokens: 9, total_tokens: 18 },
    });
  });
  for (const how of ["log", "warn", "error"] as const) vi.spyOn(console, how).mockImplementation(() => {});
});
afterEach(() => {
  switchOff();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("a question is answered with what is true of the plan, whatever the model says, and changes nothing", async () => {
  const a = app(),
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
  const mine = { world: agents.find(({ key }) => key === "big")!.world, visitor: ME };
  const before = await a.view(day, mine);
  for (words of ["Done.", null])
    for (const [text, answer] of [
      ["Why did you drop the swim?", /swimming with Leo is off today\. Leo has a fever/i],
      ["The swim is off, why?", /Leo has a fever/],
      ["When is the pitch?", /11:30 am/],
      ["Do I have to cook?", /./],
    ] as const) {
      const { says, changed } = await a.t.action(api.talk.answer.say, { ...mine, text });
      expect({ text, changed }).toEqual({ text, changed: false });
      expect(says).toMatch(answer);
      expect(says).not.toMatch(/^Done|didn’t get that/);
    }
  expect((await a.view(day, mine)).day).toEqual(before.day);

  words = "Done.";
  const both = await a.t.action(api.talk.answer.say, {
    ...{ ...mine, text: "Stand-up at 9:15. And why is the swim off?" },
  });
  expect(both.says).toMatch(/^Done\. .*stand-up.* Leo has a fever/i);
}, 60_000);
