// @vitest-environment happy-dom
// A day on the screen while time passes. The page and the app behind it are the real ones. Only the line between them is not.
import { ConvexProvider, type ConvexReactClient } from "convex/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { problems } from "day-rules";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { app, HOUR, ME, MORNING, refusal, type App } from "../../convex/test.setup";
import { DayPage } from "../pages/Day";
import { useLiveDay } from "./day";

let a: App;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ now: MORNING });
  localStorage.setItem("elsewhere.visitor", ME);
  a = app();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** This device thinks it is two hours earlier than it is. */
const SLOW = 2 * HOUR;
let queue: Promise<unknown> = Promise.resolve();
/** One after the other, by the clock of the server. */
function onServer<T>(run: () => Promise<T>): Promise<T> {
  const done = queue.then(async () => {
    vi.setSystemTime(Date.now() + SLOW);
    try {
      return await run();
    } finally {
      vi.setSystemTime(Date.now() - SLOW);
    }
  });
  queue = done.catch(() => {});
  return done;
}

/**
 * As much of Convex's browser client as a page needs. Like the real one it runs a query once, and again when something is
 * written, but not because time has passed.
 */
function line() {
  type Watched = { ask(): Promise<unknown>; answer?: unknown; tell: Set<() => void> };
  const watched = new Map<string, Watched>(),
    written: string[] = [];
  const run = async (one: Watched) => {
    one.answer = await one.ask();
    for (const tell of one.tell) tell();
  };
  const client = {
    watchQuery(query: FunctionReference<"query">, args: object = {}) {
      const key = getFunctionName(query) + JSON.stringify(args);
      let one = watched.get(key);
      if (!one) {
        watched.set(
          key,
          (one = { ask: () => onServer(() => a.t.query(query, args as never)), tell: new Set() }),
        );
        void run(one);
      }
      const { tell } = one;
      return {
        onUpdate: (changed: () => void) => (tell.add(changed), () => void tell.delete(changed)),
        journal: () => undefined,
        localQueryResult: () => one.answer,
      };
    },
    async mutation(mutation: FunctionReference<"mutation">, args: object) {
      written.push(getFunctionName(mutation));
      const answer = await onServer(() => a.t.mutation(mutation, args as never));
      await Promise.all([...watched.values()].map(run));
      return answer;
    },
  };
  return { client: client as unknown as ConvexReactClient, written };
}

function Screen({ day }: { day: Id<"days"> }) {
  const nothing = () => {};
  return (
    <DayPage app={useLiveDay({ id: day, restart: nothing, rephrase: null, brought: null, tell: nothing })} />
  );
}

/** Time passes, a minute at a time, as it does in front of an open page. */
async function wait(ms: number) {
  for (let gone = 0; gone < ms; gone += 60_000) await act(() => vi.advanceTimersByTimeAsync(60_000));
}
/** Open the day in a tab. A minute later it is there. */
async function open(day: Id<"days">) {
  const { client, written } = line();
  const page = document.createElement("div"),
    root = createRoot(page);
  await act(async () =>
    root.render(
      <ConvexProvider client={client}>
        <Screen day={day} />
      </ConvexProvider>,
    ),
  );
  await wait(60_000);
  return { page, written, close: () => act(async () => root.unmount()) };
}

test("a problem that is over leaves a page that stays open, just when the planners stop seeing it", async () => {
  const day = await a.t.mutation(api.days.start, { visitor: ME, midnight: MORNING + SLOW - 8 * HOUR });
  const mine = { day, visitor: ME };
  await onServer(() => a.t.mutation(api.words.read.intoDay, { ...mine, text: "dentist 9 to 10" }));
  await onServer(() => a.t.mutation(api.shocks.tell, { ...mine, text: "the dentist has cancelled" }));
  const planners = async () => problems((await onServer(() => a.view(day))).day).length;

  const { page, close } = await open(day);
  await wait(2 * HOUR - 3 * 60_000);
  expect(page.textContent).toContain("One thing no longer works.");
  expect(await planners()).toBe(1);
  await wait(3 * 60_000);
  expect(page.textContent).toContain("Your day works all the same");
  expect(await planners()).toBe(0);
  await close();
});

test("a day without an account lives for two days after somebody last had it open, and that costs next to no writes", async () => {
  const day = await onServer(() => a.ownDay());
  const isThereAfter = async (hours: number) => {
    vi.setSystemTime(Date.now() + hours * HOUR);
    await onServer(() => a.t.mutation(internal.sweep.run, {}));
    return (await refusal(a.view(day))) === "nothing was refused";
  };
  vi.setSystemTime(MORNING + 40 * HOUR);
  const glance = await open(day);
  for (let i = 0; i < 20; i++) await act(async () => document.dispatchEvent(new Event("visibilitychange")));
  await glance.close();
  expect(glance.written).toEqual(["days:here"]);
  expect(await isThereAfter(47)).toBe(true);

  const tab = await open(day);
  await wait(6 * HOUR);
  expect(tab.written.length).toBeLessThanOrEqual(7);
  const { length } = tab.written;
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  await wait(2 * HOUR);
  expect(tab.written).toHaveLength(length);
  await tab.close();
  expect(await isThereAfter(44)).toBe(true);
  expect(await isThereAfter(4)).toBe(false);
});
