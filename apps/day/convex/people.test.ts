// @vitest-environment edge-runtime
// The people an account keeps, what they are good for, and who never hears of them.
import { problems } from "day-rules";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { app, HOUR, ME, MORNING } from "./test.setup";
import type { App } from "./test.setup";

const ANN = { tokenIdentifier: "workos|ann", subject: "ann" };
const PHONE = "+100000000",
  EMAIL = "sam@example.com",
  TITLE = "Meet the plumber";
let a: App, ann: ReturnType<App["t"]["withIdentity"]>;
beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  a = app();
  ann = a.t.withIdentity(ANN);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Two things at once for Ann, with Sam and Kim about. She keeps Sam's number. `begins` is how long ago the day did. */
async function annsDay({ begins = 8 * HOUR, saidNo = [] as string[] } = {}) {
  const day = await ann.mutation(api.days.start, { visitor: ME, midnight: Date.now() - begins });
  await a.t.run(async (ctx) => {
    for (const [ink, name] of ["Sam", "Kim"].entries())
      await ctx.db.insert("people", { day, key: name.toLowerCase(), name, role: "adult", side: "home", ink });
    await ctx.db.insert("contacts", {
      account: ANN.tokenIdentifier,
      name: "sam",
      role: "adult",
      phone: PHONE,
      email: EMAIL,
      saidNo,
    });
  });
  for (const title of ["Call the bank", TITLE])
    await ann.mutation(api.levers.add, { day, title, place: "home", start: 600, minutes: 30 });
  return day;
}
const handToSam = (day: Id<"days">) =>
  ann.mutation(api.levers.hand, { day, thing: "meet-the-plumber", to: "sam" });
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
  expect((await ann.query(api.days.view, { day })).letters.map(({ to, reach }) => [to, reach])).toEqual([
    ["sam", { phone: PHONE, email: EMAIL }],
  ]);

  const share = (await ann.mutation(api.days.share, { day }))!;
  const token = (await ann.query(api.days.view, { day })).letters[0]!.token!;
  await ann.mutation(api.levers.add, {
    day,
    title: "Water the plants",
    place: "home",
    start: 600,
    minutes: 30,
  });
  const plans = await annsPlans(day);
  vi.stubEnv("AGENT_MODEL", "pretend");
  const ask = await ann.mutation(api.ask.start, { day });
  const heard = [
    await a.t.query(api.days.view, { day, share }),
    await a.t.query(api.replies.view, { token }),
    plans,
    await a.t.query(internal.crew.briefs, { ask }),
  ];
  for (const one of heard) {
    expect(JSON.stringify(one)).toMatch(/plumber/);
    for (const secret of [PHONE, EMAIL]) expect(JSON.stringify(one)).not.toContain(secret);
  }
});

test("whoever said no to a thing before is not asked for it again, by the rules or by a model, and the model is not told why", async () => {
  const asksSam = (agents: Awaited<ReturnType<typeof annsPlans>>) =>
    agents.some(({ letters }) => letters.some(({ to, text }) => to === "sam" && /plumber/.test(text)));
  expect(asksSam(await annsPlans(await annsDay()))).toBe(true);
  a = app();
  ann = a.t.withIdentity(ANN);
  const day = await annsDay({ saidNo: [TITLE] });
  expect(asksSam(await annsPlans(day))).toBe(false);

  vi.stubEnv("AGENT_MODEL", "pretend");
  await ann.mutation(api.ask.start, { day });
  const agent = await a.t.run(async (ctx) => (await ctx.db.query("agents").order("desc").first())!);
  const told = await a.t.mutation(internal.crew.tryLevers, {
    agent: agent._id,
    lease: agent.lease,
    pulls: [{ name: "hand", args: { thing: "meet-the-plumber", to: "sam" } }],
  });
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

test("a no can be about one part, and the rest of it is a yes", async () => {
  const day = await annsDay();
  await ann.mutation(api.levers.add, {
    day,
    title: "Pick up the parcel",
    place: "shop",
    start: 720,
    minutes: 30,
  });
  const { world } = (await annsPlans(day)).find(({ letters }) =>
    letters.some(({ to, text }) => to === "sam" && /plumber/.test(text)),
  )!;
  await ann.mutation(api.levers.hand, { world, day, thing: "pick-up-the-parcel", to: "sam" });
  await ann.mutation(api.days.sign, { day, name: " Ann " });
  await ann.mutation(api.ask.keep, { world });
  await a.pass(500);
  const { token } = (await ann.query(api.days.view, { day })).letters.findLast(
    ({ state }) => state === "sent",
  )!;
  const page = await a.t.query(api.replies.view, { token: token! });
  expect(page.from).toBe("Ann");
  expect(
    page.things
      .filter(({ needsYou }) => needsYou)
      .map(({ key }) => key)
      .toSorted(),
  ).toEqual(["meet-the-plumber", "pick-up-the-parcel"]);

  await a.t.mutation(api.replies.answer, {
    token: token!,
    answer: "no",
    cant: ["meet-the-plumber"],
    note: "I can get the parcel",
  });
  const seen = await ann.query(api.days.view, { day });
  expect(seen.letters.findLast(({ to }) => to === "sam")).toMatchObject({
    state: "no",
    partly: true,
    note: "I can get the parcel",
  });
  const broken = problems(seen.day).flatMap(({ things }) => things);
  expect(broken).toContain("meet-the-plumber");
  expect(broken).not.toContain("pick-up-the-parcel");
  await expect(a.t.mutation(api.replies.answer, { token: token!, answer: "yes" })).rejects.toThrow(
    /answered this already/,
  );
});

test("something can come up after a yes", async () => {
  const day = await annsDay();
  await handToSam(day);
  await a.pass(500);
  const token = (await ann.query(api.days.view, { day })).letters[0]!.token!;
  await a.t.mutation(api.replies.answer, { token, answer: "yes" });
  expect(problems((await ann.query(api.days.view, { day })).day)).toEqual([]);
  await a.pass(60_000);
  await a.t.mutation(api.replies.answer, { token, answer: "no" });
  const { day: now, letters } = await ann.query(api.days.view, { day });
  expect(letters[0]).toMatchObject({ state: "no", partly: false });
  expect(problems(now).flatMap(({ things }) => things)).toContain("meet-the-plumber");
});

test("a plumber gets no letter, so the owner has to tell them, and a guest never sees that list", async () => {
  const day = await annsDay();
  const seen = async (as: Pick<App["t"], "query">, more = {}) =>
    (await as.query(api.days.view, { day, ...more })).yours;
  const { world } = (await annsPlans(day))[0]!;
  await ann.mutation(api.levers.move, { day, world, thing: "meet-the-plumber", start: 900 } as never);
  await a.pass(500);
  expect(await seen(ann)).toEqual([]);
  await ann.mutation(api.ask.keep, { world });

  const [one, ...more] = await seen(ann);
  expect(one).toMatchObject({ who: "the plumber", thing: "meet-the-plumber", done: false });
  expect(more).toEqual([]);
  const share = (await ann.mutation(api.days.share, { day }))!;
  expect(await seen(a.t, { share })).toEqual([]);

  await ann.mutation(api.days.told, { day, who: one!.who, thing: one!.thing, done: true });
  expect(await seen(ann)).toEqual([{ ...one, done: true }]);
});
