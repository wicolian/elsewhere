import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { answer } from "../scripts/fake-model";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { AGENTS, limiter, PRICE_PER_TOKEN, SPEND_PER_DAY, STEPS_PER_RUN } from "./limits";
import { market, ME } from "./test.setup";
import type { Market } from "./test.setup";

const QUESTION = "How do we keep Kilnhill fed without texting anyone?";
type Body = Parameters<typeof answer>[0];
let m: Market, city: Id<"cities">, asked: Body[];
/** Put something else behind the endpoint. */
const model = (reply: (body: Body, nth: number) => Response) =>
  vi.stubGlobal("fetch", async (_url: string, { body }: { body: string }) => {
    asked.push(JSON.parse(body) as Body);
    return reply(asked.at(-1)!, asked.length);
  });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubEnv("AGENT_BASE_URL", "http://model.test/v1");
  vi.stubEnv("AGENT_API_KEY", "a-pretend-key");
  vi.stubEnv("AGENT_MODEL", "pretend");
  asked = [];
  m = market();
  city = await m.start();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("agents with a model", () => {
  test("pull real levers in their own world, and cannot name another one", async () => {
    const id = await m.t.mutation(api.ask.start, { city, visitor: ME, question: QUESTION });
    const target = (await m.t.query(api.ask.view, { ask: id })).agents.at(-1)!.world;
    model((body) => Response.json(answer(body, target)));
    const ask = await m.plans(id);
    expect(ask.mode).toBe("ai");
    expect(ask.agents.map(({ state }) => state)).toEqual(Array(AGENTS).fill("done"));
    const { world, plan } = ask.agents[0]!;
    // The script asks for a fee of 9 in another agent's world, and in another city. Neither may happen anywhere.
    expect(plan.join()).toMatch(/Kiln Ferry/);
    for (const where of [undefined, ...ask.agents.map((agent) => agent.world)]) expect((await m.view(city, where)).rules.fee.saltgate).not.toBe(9);
    expect((await m.view(city)).links.find(({ key }) => key === "north")!.open).toBe(false);
    expect((await m.view(city, world)).links.find(({ key }) => key === "north")!.open).toBe(true);
    // Told what went wrong, so a real model can correct itself. And what the visitor ruled out is not on offer.
    const told = asked.at(-1)!.messages.filter(({ role }) => role === "tool").map(({ content }) => content);
    expect(told).toContain("Those are not valid arguments for set_batch.");
    expect(told.filter((said) => said === "Those are not valid arguments for set_fee.")).toHaveLength(2);
    expect(told).toContain("There is no tool called burn_it_down.");
    expect(asked[0]!.tools.map((tool) => tool.function.name)).not.toContain("text_customers");
    expect(JSON.stringify(asked)).not.toContain(ME);
  });

  test("an endpoint that is down ends the ask with a reason, and nothing is left waiting", async () => {
    model(() => new Response("no", { status: 401 }));
    const ask = await m.ask(city, QUESTION);
    expect(ask.state).toBe("ready");
    for (const { state, doing, rank } of ask.agents) expect({ state, doing, rank }).toEqual({ state: "failed", doing: "The model answered with an error (401).", rank: null });
  });

  test("a model that never finishes is stopped after so many steps", async () => {
    model(() => Response.json({ choices: [{ message: { content: "Let me think about that." } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }));
    const ask = await m.ask(city, QUESTION);
    expect(ask.state).toBe("ready");
    expect(asked.length).toBe(AGENTS * STEPS_PER_RUN);
  });

  test("an agent stays within its share, and the rest goes back into the day's budget", async () => {
    // One call like this nearly empties an agent's share, so there is no second one.
    const usage = { prompt_tokens: 48_000, completion_tokens: 100 };
    model((body) => Response.json({ ...answer(body), usage }));
    const ask = await m.ask(city, QUESTION);
    for (const { state, doing } of ask.agents) expect({ state, doing }).toEqual({ state: "failed", doing: "This agent has used up its AI budget." });
    expect(asked).toHaveLength(AGENTS);
    await m.pass(1_000);
    const left = SPEND_PER_DAY - AGENTS * (usage.prompt_tokens * PRICE_PER_TOKEN.input + usage.completion_tokens * PRICE_PER_TOKEN.output);
    const affords = (count: number) => m.t.run(async (ctx) => (await limiter.check(ctx, "modelSpend", { count })).ok);
    expect([await affords(left), await affords(left + 1)]).toEqual([true, false]);
  });

  test("with today's money spent, scripted agents answer and say so", async () => {
    model(() => { throw new Error("Nobody may call the model"); });
    await m.t.run((ctx) => limiter.limit(ctx, "modelSpend", { count: SPEND_PER_DAY }));
    const ask = await m.ask(city, QUESTION);
    expect(ask).toMatchObject({ mode: "scripted", state: "ready" });
    expect(ask.note).toMatch(/AI budget for today is used up/);
    expect(asked).toEqual([]);
  });
});
