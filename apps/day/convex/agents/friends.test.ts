// @vitest-environment node
// Eight planners on a day that somebody typed. Only the model at the other end of the line is not the real one.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { HOW_TO_CHOOSE, HOW_TO_READ, TEMPERS, wayIn } from "day-rules";
import { api } from "../_generated/api";
import "../words/model";
import { answer } from "../../scripts/fake-model";
import type { Body } from "../../scripts/fake-model";
import type { Piece } from "../trace";
import { askTheFriends } from "./friends";
import type { Brief } from "./planner";
import { app, HOUR, ME, MODEL_URL, switchOnModel } from "../test.setup";

let switchOff: () => void;
beforeEach(() => {
  for (const its of ["READER_MODEL", "SENSE_MODEL", "FRIEND_MODEL"]) vi.stubEnv(its, "pretend");
  switchOff = switchOnModel();
});
afterEach(() => {
  switchOff();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const TOP = "Orla lets the plumber in.",
  IF = "If Orla can’t, the plumber comes at 6 pm.";
/** Two things at one hour. Seven of the eight are of no use to whoever chooses, and one looks again and finds something. */
async function clash() {
  const day = {
    ...{
      now: "8:00",
      people: [{ name: "Orla", is: "adult", can: "let the plumber in" }],
      facts: [],
      away: [],
      plans: [],
    },
    problem: "The plumber comes during the interview.",
    stops: [
      { n: 1, title: "Interview", start: "14:00", end: "15:00", who: "you" },
      {
        n: 2,
        title: "Plumber",
        can: ["Orla"],
        start: "14:00",
        end: "15:00",
        who: "you",
        wrong: "You are in the interview.",
      },
    ],
  };
  const way = (says: string, step: object, to: string) => ({
    ...{ says, steps: [{ n: 2, says, ...step }], open: null },
    messages: [{ to, asks: true, text: "Is that all right?" }],
  });
  vi.stubGlobal("fetch", async (to: unknown, { body }: RequestInit) => {
    if (!String(to).startsWith(MODEL_URL)) return new Response("{}");
    const { messages } = JSON.parse(String(body)) as Body,
      asked = messages[0]!.content,
      all = JSON.stringify(messages);
    const what =
      asked === HOW_TO_READ
        ? day
        : asked === HOW_TO_CHOOSE
          ? // Only the first one is any good to them.
            {
              looked: [],
              best: [1],
              same: [],
              bad: [2, 3, 4, 5, 6, 7, 8].map((n) => ({ n, why: "Orla can" })),
            }
          : all.includes("If Orla can’t, ")
            ? way(IF, { do: "move", start: "18:00", end: "19:00" }, "the plumber")
            : all.includes("The others tell these ways already")
              ? { says: "", steps: [] }
              : way(TOP, { do: "give", who: "Orla" }, "Orla");
    return Response.json({
      ...answer({ messages: [] }),
      choices: [
        { index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(what) } },
      ],
    });
  });
  const a = app(),
    id = await a.t.mutation(api.days.start, { visitor: ME, midnight: Date.now() - 8 * HOUR });
  await a.t.mutation(api.words.read.intoDay, {
    ...{ day: id, visitor: ME },
    text: "Interview at 2 to 3, plumber at 2 to 3. Orla can let the plumber in.",
  });
  await vi.waitFor(async () => expect((await a.view(id)).reading).toBe(false), { timeout: 10_000 });
  const real = (await a.view(id)).day;
  return { a, id, real };
}

test("whoever chooses cannot take away the plan for when somebody says no, and that one never stands on top", async () => {
  const { a, id, real } = await clash();
  const ask = await a.t.mutation(api.ask.start, { day: id, visitor: ME });
  const seen = await vi.waitFor(
    async () => {
      const now = await a.t.query(api.ask.view, { ask, visitor: ME });
      expect(now.state).toBe("ready");
      return now;
    },
    { timeout: 20_000, interval: 100 },
  );
  const told = await Promise.all(
    seen.agents
      .toSorted((one, other) => one.rank! - other.rank!)
      .map(async ({ world }) => wayIn(real, (await a.view(id, { world, visitor: ME })).day)?.says),
  );
  expect(told[0]).toBe(TOP);
  expect(told.at(-1)).toBe(IF);
});

test("a busy server that turns writes away does not take the other planners with it", async () => {
  const { real } = await clash(),
    jobs = TEMPERS.map(({ key }) => ({ agent: key, lease: key, temper: key }));
  const tries = new Map<string, number>(),
    finished: string[] = [];
  const ctx = {
    // The first one is never let in, the second one only when it asks again.
    runMutation: async (_: unknown, { agent, pulls }: { agent: string; pulls?: unknown }) => {
      if (!pulls) return void finished.push(agent);
      const go = (tries.get(agent) ?? 0) + 1;
      tries.set(agent, go);
      if (agent === jobs[0]!.agent || (agent === jobs[1]!.agent && go === 1)) throw new Error("Too slow");
    },
  };
  const piece = async (_: unknown, work: (its: object) => unknown) => work({ note: () => {} });
  const model = { providerId: "own", modelId: "pretend", url: MODEL_URL, apiKey: "none" };
  const order = await askTheFriends(ctx as never, { day: real, jobs } as unknown as Brief, model, {
    piece,
  } as unknown as Piece);
  expect(finished.toSorted()).toEqual(jobs.map(({ agent }) => agent).toSorted());
  // The rules make a plan for the first one. The others have theirs.
  expect(order).not.toContain(jobs[0]!.agent);
  expect(order).toHaveLength(7);
});

test("a plan that the clock finds fault with is not shown while the others still think", async () => {
  const { real } = await clash(),
    jobs = TEMPERS.map(({ key }) => ({ agent: key, lease: key, temper: key })),
    [, second] = TEMPERS;
  const usual = globalThis.fetch;
  /** The one who has the plumber come in the middle of the interview, and says so again when asked twice. */
  vi.stubGlobal("fetch", async (to: unknown, init: RequestInit) => {
    if (!String(init.body).includes(JSON.stringify(second!.brief).slice(1, -1)))
      return usual(to as string, init);
    const says = "The plumber comes at 2:30 pm.";
    const way = { says, steps: [{ n: 2, do: "move", start: "14:30", says }], open: null, messages: [] };
    return Response.json({
      ...answer({ messages: [] }),
      choices: [
        { index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(way) } },
      ],
    });
  });
  const seen: string[] = [];
  const ctx = {
    runMutation: async (
      _: unknown,
      { agent, pulls }: { agent: string; pulls?: { args: { says?: string } }[] },
    ) => {
      if (pulls && agent === second!.key) seen.push(pulls.map(({ args }) => args.says).join());
    },
  };
  const piece = async (_: unknown, work: (its: object) => unknown) => work({ note: () => {} });
  const model = { providerId: "own", modelId: "pretend", url: MODEL_URL, apiKey: "none" };
  await askTheFriends(ctx as never, { day: real, jobs } as unknown as Brief, model, {
    piece,
  } as unknown as Piece);
  expect(seen).toEqual([TOP]);
});
