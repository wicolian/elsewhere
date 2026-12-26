// @vitest-environment node
// What somebody says to the plan they keep is not over when the next thing goes wrong.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../_generated/api";
import { app, ME, MORNING } from "../test.setup";

beforeEach(() => void vi.useFakeTimers({ now: MORNING }));
afterEach(() => void vi.useRealTimers());

test("what they said to the plan they kept holds for all eight of the next round, until they take it back", async () => {
  const a = app(),
    day = await a.brokenDay(),
    mine = { day, visitor: ME };
  const { world } = (await a.plans(day)).agents.find(({ key }) => key === "keep")!;
  const inPlan = { world, visitor: ME };
  const say = async (text: string) =>
    expect(await a.t.action(api.talk.answer.say, { ...inPlan, text })).toMatchObject({ changed: true });
  const wishes = async () => (await a.view(day)).day.wishes?.map(({ says }) => says) ?? [];

  await say("Don't ask Dad");
  await say("Stand-up at 9:15");
  await a.t.mutation(api.talk.desk.undo, inPlan);
  await say("Dinner at 7:30 pm");
  expect(await wishes()).toEqual([]);
  await a.t.mutation(api.ask.keep, inPlan);
  expect(await wishes()).toEqual(["Not Dad", "The birthday dinner for Jo stays at 7:30 pm"]);

  await a.pass(6_000);
  const { token } = (await a.view(day)).letters.find(({ to }) => to === "maya")!;
  await a.t.mutation(api.replies.answer, { token: token!, answer: "no" });
  const { agents } = await a.plans(day);
  expect(agents).toHaveLength(8);
  for (const { key, world, unkept } of agents) {
    const { things } = (await a.view(day, { visitor: ME, world })).day;
    expect(things.filter(({ doer, state }) => doer === "dad" && state === "on")).toEqual([]);
    expect({ key, unkept, dinner: things.find(({ key }) => key === "dinner")!.start }).toEqual({
      ...{ key, unkept: [], dinner: 19 * 60 + 30 },
    });
  }

  await a.t.mutation(api.days.takeBack, { ...mine, wish: "wish-not-dad" });
  expect(await wishes()).toEqual(["The birthday dinner for Jo stays at 7:30 pm"]);
});
