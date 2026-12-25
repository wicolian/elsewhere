// @vitest-environment edge-runtime
// The people an account keeps, what they are good for, and who never hears of them.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { app, HOUR, ME, MORNING } from "./test.setup";
import type { App } from "./test.setup";

const ANN = { tokenIdentifier: "workos|ann", subject: "ann" };
const PHONE = "+100000000", EMAIL = "sam@example.com", TITLE = "Meet the plumber";
let a: App, ann: ReturnType<App["t"]["withIdentity"]>;
beforeEach(() => { vi.useFakeTimers({ now: MORNING }); a = app(); ann = a.t.withIdentity(ANN); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

/** Two things at once for Ann, with Sam and Kim about. She keeps Sam's number. `begins` is how long ago the day did. */
async function annsDay({ begins = 8 * HOUR, saidNo = [] as string[] } = {}) {
  const day = await ann.mutation(api.days.start, { visitor: ME, midnight: Date.now() - begins });
  await a.t.run(async (ctx) => {
    for (const [ink, name] of ["Sam", "Kim"].entries()) await ctx.db.insert("people", { day, key: name.toLowerCase(), name, role: "adult", side: "home", ink });
    await ctx.db.insert("contacts", { account: ANN.tokenIdentifier, name: "sam", role: "adult", phone: PHONE, email: EMAIL, saidNo });
  });
  for (const title of ["Call the bank", TITLE]) await ann.mutation(api.levers.add, { day, title, place: "home", start: 600, minutes: 30 });
  return day;
}
const handToSam = (day: Id<"days">) => ann.mutation(api.levers.hand, { day, thing: "meet-the-plumber", to: "sam" });
async function annsPlans(day: Id<"days">) {
  const ask = await ann.mutation(api.ask.start, { day });
  for (let i = 0; i < 100; i++) {
    const seen = await ann.query(api.ask.view, { ask });
    if (seen.state !== "working") return seen.agents;
    await a.pass(500);
  }
  throw new Error("The agents never came back");
}

test("the owner can reach whoever they keep, and a guest, a plan and a model cannot", async () => {
  const day = await annsDay();
  await handToSam(day);
  await a.pass(500);
  expect((await ann.query(api.days.view, { day })).letters.map(({ to, reach }) => [to, reach])).toEqual([["sam", { phone: PHONE, email: EMAIL }]]);

  const share = (await ann.mutation(api.days.share, { day }))!;
  const token = (await ann.query(api.days.view, { day })).letters[0]!.token!;
  await ann.mutation(api.levers.add, { day, title: "Water the plants", place: "home", start: 600, minutes: 30 });
  const plans = await annsPlans(day);
  vi.stubEnv("AGENT_MODEL", "pretend");
  const ask = await ann.mutation(api.ask.start, { day });
  const heard = [
    await a.t.query(api.days.view, { day, share }), await a.t.query(api.replies.view, { token }), plans,
    await a.t.query(internal.crew.briefs, { ask }),
  ];
  for (const one of heard) {
    expect(JSON.stringify(one)).toMatch(/plumber/);
    for (const secret of [PHONE, EMAIL]) expect(JSON.stringify(one)).not.toContain(secret);
  }
});

test("whoever said no to a thing before is not asked for it again, by the rules or by a model, and the model is not told why", async () => {
  const asksSam = (agents: Awaited<ReturnType<typeof annsPlans>>) => agents.some(({ letters }) => letters.some(({ to, text }) => to === "sam" && /plumber/.test(text)));
  expect(asksSam(await annsPlans(await annsDay()))).toBe(true);
  a = app();
  ann = a.t.withIdentity(ANN);
  const day = await annsDay({ saidNo: [TITLE] });
  expect(asksSam(await annsPlans(day))).toBe(false);

  vi.stubEnv("AGENT_MODEL", "pretend");
  await ann.mutation(api.ask.start, { day });
  const agent = await a.t.run(async (ctx) => (await ctx.db.query("agents").order("desc").first())!);
  const told = await a.t.mutation(internal.crew.tryLevers, { agent: agent._id, lease: agent.lease, pulls: [{ name: "hand", args: { thing: "meet-the-plumber", to: "sam" } }] });
  expect(told).toMatchObject({ works: false });
  expect(told.says[0]).toMatch(/^They can't take this one\. Ask somebody else\. Problems left/);
});

test("a letter for a day that is still to come says which day", async () => {
  const day = await annsDay({ begins: -4 * HOUR });
  await handToSam(day);
  await a.pass(500);
  const { text } = (await ann.query(api.days.view, { day })).letters[0]!;
  // It is Tuesday 12 January, 8 pm where Ann is.
  expect(text).toMatch(/^Hi Sam\. This is about Wednesday 13 January\. /);
  expect(text).not.toMatch(/today/);
});
