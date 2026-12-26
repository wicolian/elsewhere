// @vitest-environment edge-runtime
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { problems } from "day-rules";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { tellPlans } from "./desk";
import { app, ME, MORNING, refusal } from "./test.setup";
import type { App } from "./test.setup";

/** Here the model takes the job and is never heard of again. `think.test.ts` is about models that do answer. */
vi.mock("./think", async () => {
  const { internalActionGeneric } = await import("convex/server");
  const silence = internalActionGeneric({ handler: async () => {} });
  return { work: silence, warmUp: silence };
});

/** No model has been recorded yet, so here is one that was. It does what works for one agent, and too little for another. */
vi.mock("./recordings", () => ({
  RECORDINGS: [
    {
      sample: "parent",
      shock: "fever",
      model: "pretend",
      on: "2027-01-01",
      pulls: {
        home: [
          ["goOnline", "pitch"],
          ["later", "dentist"],
          ["later", "lunch"],
          ["drop", "swim"],
          ["atHome", "dinner"],
        ].map(([name, thing]) => ({ name, args: { thing } })),
        big: [{ name: "drop", args: { thing: "swim" } }],
      },
    },
  ],
}));

let a: App;
beforeEach(() => {
  vi.useFakeTimers({ now: MORNING });
  a = app();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const bestOf = (seen: Awaited<ReturnType<App["plans"]>>) => seen.agents.find(({ rank }) => rank === 1)!;
const keep = (world: string, more: object = {}) =>
  a.t.mutation(api.ask.keep, { world, visitor: ME, ...more });
const lettersOf = async (day: Id<"days">) => (await a.view(day)).letters;
/** A day of your own that cannot work: two things at once, and somebody who could take one. */
async function clashing() {
  const day = await a.ownDay();
  await a.t.run((ctx) =>
    ctx.db.insert("people", { day, key: "sam", name: "Sam", role: "adult", side: "home", ink: 1 }),
  );
  await a.t.mutation(api.levers.add, {
    day,
    visitor: ME,
    title: "Meet the plumber",
    place: "home",
    start: 605,
    minutes: 30,
    with: ["sam"],
  });
  return day;
}

describe("eight plans", () => {
  test("all work, no two are the same, and nothing is real yet", async () => {
    const day = await a.brokenDay();
    const before = await a.view(day);
    const { agents } = await a.plans(day);
    expect(agents.map(({ problems }) => problems)).toEqual(Array(8).fill([]));
    expect(agents.map(({ rank }) => rank).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const days = await Promise.all(
      agents.map(async ({ world }) => JSON.stringify((await a.view(day, { world, visitor: ME })).day.things)),
    );
    expect(new Set(days).size).toBe(8);
    const after = await a.view(day);
    expect(after.day.things).toEqual(before.day.things);
    expect(after.letters).toEqual([]);
  });

  test("keeping one makes it real, sends its letters once and closes the other seven", async () => {
    const day = await a.brokenDay();
    const seen = await a.plans(day),
      best = bestOf(seen);
    const plan = await a.view(day, { world: best.world, visitor: ME });
    const { letters } = await a.t.query(api.ask.review, { world: best.world, visitor: ME });
    expect(letters.length).toBeGreaterThan(0);
    expect(await keep(best.world)).toMatchObject({ ok: true, sent: letters.length });
    await a.pass(500);

    expect((await a.view(day)).day.things).toEqual(plan.day.things);
    expect((await lettersOf(day)).map(({ to, text }) => [to, text]).sort()).toEqual(
      letters.map(({ to, text }) => [to, text]).sort(),
    );
    for (const { world } of seen.agents) expect(await refusal(keep(world))).toMatch(/no longer open/);
  });

  test("nobody is asked which one counts when you moved something to the time the plan has too", async () => {
    const day = await a.brokenDay();
    const { agents } = await a.plans(day);
    const startOf = async (world?: string) =>
      new Map((await a.view(day, { world, visitor: ME })).day.things.map(({ key, start }) => [key, start]));
    const real = await startOf();
    const [plan, thing, start] = await (async () => {
      for (const { world } of agents)
        for (const [thing, start] of await startOf(world))
          if (real.has(thing) && real.get(thing) !== start) return [world, thing, start] as const;
      throw new Error("No plan moves anything");
    })();
    // Only the row, without telling the plans, as if the answer was not in yet.
    await a.t.run(async (ctx) => {
      const rows = await ctx.db.query("things").collect();
      const { _id } = rows.find((row) => row.day === day && row.key === thing)!;
      await ctx.db.patch(_id, { start });
    });
    const { clashes } = await a.t.query(api.ask.review, { world: plan, visitor: ME });
    expect(clashes).toEqual([]);
  });

  test("your own change in the meantime is a clash to settle, not something a plan runs over", async () => {
    const day = await a.brokenDay();
    const { agents } = await a.plans(day);
    const { world } = agents.find(({ changes }) =>
      changes.some(({ thing, kind }) => thing === "dentist" && kind !== "off"),
    )!;
    await a.t.mutation(api.levers.drop, { day, visitor: ME, thing: "dentist" });
    await a.pass(500);
    const { clashes } = await a.t.query(api.ask.review, { world, visitor: ME });
    expect(clashes.length).toBeGreaterThan(0);
    const before = await a.view(day);
    expect(await keep(world)).toMatchObject({ ok: false });
    await a.pass(500);
    expect(await a.view(day)).toMatchObject({ day: { things: before.day.things }, letters: before.letters });
    expect(
      await keep(world, { settle: Object.fromEntries(clashes.map(({ key }) => [key, "reality"])) }),
    ).toMatchObject({ ok: true });
    expect((await a.view(day)).day.things.find(({ key }) => key === "dentist")).toMatchObject({
      state: "off",
    });
  });

  test("a model that never comes back costs time and not a plan", async () => {
    vi.stubEnv("AGENT_MODEL", "pretend");
    const { agents } = await a.plans(await a.brokenDay());
    expect(agents.map(({ problems, fixedByRules }) => [problems, fixedByRules])).toEqual(
      Array(8).fill([[], true]),
    );
  });
});

test("a model's run from earlier is played again as what it is, the rules help it out, and it is only for the day it was made on", async () => {
  const day = await a.brokenDay();
  const by = (seen: Awaited<ReturnType<App["plans"]>>) =>
    Object.fromEntries(
      seen.agents.map(({ key, mode, fixedByRules, problems }) => [
        key,
        [mode, fixedByRules, problems.length],
      ]),
    );
  expect(by(await a.plans(day))).toMatchObject({
    home: ["replay", false, 0],
    big: ["rules", true, 0],
    keep: ["rules", false, 0],
  });
  await a.t.mutation(api.levers.later, { day, visitor: ME, thing: "dentist" });
  expect(by(await a.plans(day))).toMatchObject({ home: ["rules", false, 0], big: ["rules", false, 0] });
});

describe("the real day moves on while plans are open", () => {
  test("a no reaches every plan: each one works on the day as it is now, or says that it does not", async () => {
    const day = await a.brokenDay();
    await keep(bestOf(await a.plans(day)).world);
    await a.pass(500);
    const asked = (await lettersOf(day)).filter(({ asks, state }) => asks && state === "sent");
    const no = (who: string) =>
      a.t.mutation(api.replies.answer, { token: asked.find(({ to }) => to === who)!.token!, answer: "no" });
    await no("jo");
    await a.plans(day);
    await no("dad");
    await a.pass(500);
    const real = (await a.view(day)).day;
    expect(real.blocks.some(({ key }) => key.startsWith("no-dad"))).toBe(true);
    const id = (await a.t.query(api.ask.current, { day, visitor: ME }))!;
    for (
      let i = 0;
      i < 60 && (await a.t.query(api.ask.view, { ask: id, visitor: ME })).state === "working";
      i++
    )
      await a.pass(500);
    const { state, agents } = await a.t.query(api.ask.view, { ask: id, visitor: ME });
    expect(state).toBe("ready");
    for (const { world, problems: told } of agents) {
      const plan = (await a.view(day, { world, visitor: ME })).day;
      expect(plan.blocks).toEqual(real.blocks);
      expect(problems(plan).length).toBe(told.length);
    }
    expect(agents.some(({ problems }) => !problems.length)).toBe(true);
  });
});

describe("nobody is left waiting", () => {
  const seen = (ask: Id<"asks">) => a.t.query(api.ask.view, { ask, visitor: ME });

  test("a timer from before the day changed does not cut off the plans made after it", async () => {
    const day = await a.brokenDay();
    const ask = await a.t.mutation(api.ask.start, { day, visitor: ME });
    await a.pass(14_900, 100);
    expect((await seen(ask)).state).toBe("ready");
    // Nobody can help any more. All plans are mended in a few steps, and the old timer is about to go off.
    await a.t.run(async (ctx) => {
      for (const who of ["jo", "dad"])
        await ctx.db.insert("blocks", { day, key: who, who, from: 0, until: 1440, where: null, why: "Ill" });
    });
    await a.t.run((ctx) => tellPlans(ctx, day));
    await a.pass(50, 50);
    expect((await seen(ask)).state).toBe("working");
    await a.pass(10_000, 100);
    const { state, agents } = await seen(ask);
    expect(state).toBe("ready");
    expect(agents.map(({ problems }) => problems)).toEqual(Array(8).fill([]));
  });

  test("when the last step was lost, the plans come all the same", async () => {
    const { agents } = await a.plans(await a.brokenDay());
    const ask = await a.t.run(async (ctx) => {
      const { _id, readyAt } = (await ctx.db.query("asks").first())!;
      await ctx.db.patch("asks", _id, { state: "working" });
      return { ask: _id, since: readyAt };
    });
    await a.t.mutation(internal.ask.hurry, { ...ask, last: true });
    await a.pass(500);
    const after = await seen(ask.ask);
    expect(after.state).toBe("ready");
    expect(after.agents.map(({ rank }) => rank).sort()).toEqual(agents.map(({ rank }) => rank).sort());
  });
});

test("what a day leaves behind does not grow with every ask and every change", async () => {
  const day = await clashing();
  for (let i = 0; i < 3; i++) await a.plans(day);
  for (let i = 0; i < 8; i++) {
    const start = 700 + 20 * i;
    await a.t.mutation(api.levers.move, { day, visitor: ME, thing: "meet-the-plumber", start });
    await a.pass(1_000);
  }
  const count = await a.t.run(async (ctx) => ({
    asks: (await ctx.db.query("asks").collect()).length,
    agents: (await ctx.db.query("agents").collect()).length,
    letters: (await ctx.db.query("letters").collect()).length,
    replies: (await ctx.db.query("replies").collect()).length,
  }));
  expect(count).toEqual({ asks: 1, agents: 8, letters: 4, replies: 4 });
});

describe("letters and answers", () => {
  async function sent() {
    const day = await clashing();
    const { agents } = await a.plans(day);
    const { world } = agents.find(({ letters }) => letters.some(({ to, asks }) => to === "sam" && asks))!;
    await a.t.mutation(api.letters.write, {
      day,
      world,
      visitor: ME,
      to: "sam",
      text: "Can you do me a favour?",
    });
    await keep(world);
    await a.pass(500);
    const letter = (await lettersOf(day)).find(({ to, state }) => to === "sam" && state === "sent")!;
    return { day, letter, token: letter.token! };
  }

  test("go out in your words, and open a page about that person's part and nothing else", async () => {
    const { day, letter, token } = await sent();
    expect(letter).toMatchObject({ state: "sent", text: "Can you do me a favour?" });
    await a.t.mutation(api.levers.add, {
      day,
      visitor: ME,
      title: "Something private",
      place: "home",
      start: 900,
      minutes: 30,
    });
    const page = await a.t.query(api.replies.view, { token });
    expect(page.text).toBe("Can you do me a favour?");
    expect(page.things.length).toBeGreaterThan(0);
    for (const secret of ["Something private", ME, day]) expect(JSON.stringify(page)).not.toContain(secret);
    expect(await refusal(a.t.query(api.replies.view, { token: "guess" }))).toMatch(/old/);
  });

  test("a no breaks the day again, and eight new plans leave that person out of it", async () => {
    const { day, token } = await sent();
    expect(problems((await a.view(day)).day)).toEqual([]);
    await a.t.mutation(api.replies.answer, { token, answer: "no", note: "I am away" });
    expect(problems((await a.view(day)).day).length).toBeGreaterThan(0);
    expect(
      (await lettersOf(day)).find(({ to, state }) => to === "sam" && state !== "replaced"),
    ).toMatchObject({ state: "no", note: "I am away" });
    expect(await refusal(a.t.mutation(api.replies.answer, { token, answer: "yes" }))).toMatch(/answered/);
    const { agents } = await a.plans(day);
    expect(agents.some(({ problems, state }) => state === "done" && !problems.length)).toBe(true);
  });

  test("whoever says no is asked to take over nothing else that day, by the rules or by a model", async () => {
    const day = await a.brokenDay();
    await keep(bestOf(await a.plans(day)).world);
    await a.pass(500);
    await a.t.mutation(api.replies.answer, {
      token: (await lettersOf(day)).find(({ to, state }) => to === "dad" && state === "sent")!.token!,
      answer: "no",
    });
    const has = (seen: Awaited<ReturnType<App["view"]>>) =>
      seen.day.things.filter(({ doer, state }) => doer === "dad" && state === "on").map(({ key }) => key);
    const before = has(await a.view(day));
    for (const { world, problems } of (await a.plans(day)).agents) {
      expect(problems).toEqual([]);
      expect(before).toEqual(expect.arrayContaining(has(await a.view(day, { world, visitor: ME }))));
    }

    vi.stubEnv("AGENT_MODEL", "pretend");
    await a.t.mutation(api.ask.start, { day, visitor: ME });
    const { _id: agent, lease } = await a.t.run(
      async (ctx) => (await ctx.db.query("agents").order("desc").first())!,
    );
    const { says } = await a.t.mutation(internal.crew.tryLevers, {
      agent,
      lease,
      pulls: [{ name: "hand", args: { thing: "swim", to: "dad" } }],
    });
    expect(says[0]).toMatch(/^They can't take this one\. Ask somebody else\./);
  });

  test("whoever says no to a thing is not asked for it again that day, at any hour", async () => {
    const day = await a.brokenDay();
    const lunchOf = (seen: Awaited<ReturnType<App["view"]>>) =>
      seen.day.things.find(({ key }) => key === "lunch")!;
    // Dad comes over instead of going out.
    await a.t.mutation(api.levers.atHome, { day, visitor: ME, thing: "lunch" });
    await a.pass(500);
    const token = (await lettersOf(day)).find(({ to }) => to === "dad")!.token!;
    await a.t.mutation(api.replies.answer, { token, answer: "no" });
    for (const { world, problems } of (await a.plans(day)).agents) {
      expect(problems).toEqual([]);
      expect(lunchOf(await a.view(day, { world, visitor: ME })).state).not.toBe("on");
    }
    // Your own hands may still do it: you may have talked to Dad.
    await a.t.mutation(api.levers.move, { day, visitor: ME, thing: "lunch", start: 900 });
    expect(problems((await a.view(day)).day).map(({ says }) => says)).not.toContainEqual(
      expect.stringMatching(/^Dad said no/),
    );
  });

  test("a no says what they can't do, once, and the letters after it do not tell on them", async () => {
    const day = await a.t.mutation(api.days.start, { visitor: ME, sample: "parent" }),
      mine = { day, visitor: ME };
    await a.t.mutation(api.levers.atHome, { ...mine, thing: "dinner" });
    await a.pass(500);
    const token = (await lettersOf(day)).find(({ to }) => to === "jo")!.token!;
    await a.t.mutation(api.replies.answer, { token, answer: "no" });
    const { day: now } = await a.view(day);
    expect(now.wrong).toBe("Jo can't do the birthday dinner at home.");
    expect(problems(now).map(({ says }) => says)).toEqual([expect.stringMatching(/^Jo said no, so /)]);

    await a.t.mutation(api.levers.later, { ...mine, thing: "lunch" });
    await a.t.mutation(api.levers.later, { ...mine, thing: "dinner" });
    const last = (who: string) =>
      lettersOf(day).then((all) => all.filter(({ to }) => to === who).at(-1)!.text);
    expect(await last("dad")).toMatch(/^Hi Dad\. One of my plans fell through\. /);
    expect(await last("dad")).not.toMatch(/Jo/);
    expect(await last("jo")).toMatch(/^Hi Jo\. Thank you for telling me\. /);
  });

  test("on a sample day one person waits for you to answer in their place, longer with their page open, and says no without you", async () => {
    const keptDay = async () => {
      const day = await a.brokenDay();
      await keep(bestOf(await a.plans(day)).world);
      await a.pass(12_000);
      const waiting = (await lettersOf(day)).filter(({ asks, state }) => asks && state === "sent");
      expect(waiting).toHaveLength(1);
      return { day, token: waiting[0]!.token!, who: waiting[0]!.to };
    };
    const stateOf = async ({ day, who }: { day: Id<"days">; who: string }) =>
      (await lettersOf(day)).findLast(({ to }) => to === who)!.state;

    const said = await keptDay();
    await a.t.mutation(api.replies.answer, { token: said.token, answer: "yes" });
    await a.pass(60_000, 5_000);
    expect(await stateOf(said)).toBe("yes");
    expect((await lettersOf(said.day)).some(({ state }) => state === "no")).toBe(false);

    const opened = await keptDay();
    await a.t.mutation(api.replies.open, { token: opened.token });
    await a.pass(120_000, 5_000);
    expect(await stateOf(opened)).toBe("sent");
    await a.pass(90_000, 5_000);
    expect(await stateOf(opened)).toBe("no");
  });

  // Saying "Dad can't look after Leo" would make the next plan look foolish when it asks Dad to do it in the evening.
  test("a no to something long says from when until when, and a no to something short does not", async () => {
    const day = await a.brokenDay(),
      mine = { day, visitor: ME };
    const wrongAfterNo = async (thing: string) => {
      await a.t.mutation(api.levers.hand, { ...mine, thing, to: "dad" });
      await a.pass(500);
      const { token } = (await lettersOf(day)).findLast(({ to, state }) => to === "dad" && state === "sent")!;
      await a.t.mutation(api.replies.answer, { token: token!, answer: "no" });
      return (await a.view(day)).day.wrong;
    };
    expect(await wrongAfterNo("care")).toMatch(/^Dad can't look after Leo from .+ to 6 pm\.$/);
    expect(await wrongAfterNo("pickup")).toBe("Dad can't pick up Leo.");
  });

  test("whoever says no is told that their own thing waits, and not asked whether it may", async () => {
    const day = await a.brokenDay(),
      mine = { day, visitor: ME };
    await a.t.mutation(api.levers.hand, { ...mine, thing: "care", to: "dad" });
    await a.pass(500);
    const { token } = (await lettersOf(day)).find(({ to }) => to === "dad")!;
    await a.t.mutation(api.replies.answer, { token: token!, answer: "no" });
    await a.t.mutation(api.levers.later, { ...mine, thing: "lunch" });
    await a.pass(500);
    const last = (await lettersOf(day)).findLast(({ to }) => to === "dad")!;
    expect(last).toMatchObject({ asks: false, about: ["lunch"] });
    expect(last.text).toContain("lunch another day");
  });
});

test("what you ask of all eight is kept by all eight, is nobody else's to read or undo, and one tap takes it back", async () => {
  const day = await a.brokenDay();
  const share = (await a.t.mutation(api.days.share, { day, visitor: ME }))!;
  /** How many of the eight give Dad something to do. */
  const withDad = async ({ agents }: Awaited<ReturnType<App["plans"]>>) => {
    const days = await Promise.all(agents.map(({ world }) => a.view(day, { world, visitor: ME })));
    return days.filter((one) => one.day.things.some(({ doer }) => doer === "dad")).length;
  };
  expect(await withDad(await a.plans(day))).toBeGreaterThan(0);

  await a.t.mutation(api.shocks.tell, { day, visitor: ME, text: "Don't ask Dad. The pitch can wait" });
  await a.pass(200, 5);
  const { wishes } = (await a.view(day)).day;
  expect(wishes?.map(({ says }) => says)).toEqual(["Not Dad", "The big pitch can wait"]);
  // Dad may be the one with the link.
  expect((await a.view(day, { share })).day).not.toHaveProperty("wishes");
  const seen = await a.plans(day);
  expect(await withDad(seen)).toBe(0);
  expect(seen.agents.map(({ problems, unkept }) => [problems, unkept])).toEqual(Array(8).fill([[], []]));

  const dad = { day, wish: wishes![0]!.key };
  expect(await refusal(a.t.mutation(api.days.takeBack, { ...dad, share }))).toMatch(/Only the person/);
  expect((await a.view(day)).day.wishes).toHaveLength(2);
  await a.t.mutation(api.days.takeBack, { ...dad, visitor: ME });
  expect((await a.view(day)).day.wishes?.map(({ says }) => says)).toEqual(["The big pitch can wait"]);
  expect(await a.t.query(api.ask.current, { day, visitor: ME })).toBeNull();
});
