// The whole app in memory, with a hand on its clock.
import { register as registerLimiter } from "@convex-dev/rate-limiter/test";
import { register as registerPhoton } from "@photon-ai/convex/test";
import { convexTest } from "convex-test";
import { register as registerWorlds } from "convex-elsewhere/test";
import { vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.*s");

export const ME = "visitor-one-0123456789",
  STRANGER = "visitor-two-0123456789";
/** 8 in the morning, somewhere. */
export const MORNING = Date.UTC(2027, 0, 12, 8);
export const HOUR = 3_600_000;

export function app() {
  const t = convexTest(schema, modules);
  registerWorlds(t);
  registerLimiter(t);
  registerPhoton(t);
  const mine = (day: Id<"days">) => ({ day, visitor: ME });
  const app = {
    t,
    /** Let time pass, and everything that falls due with it. */
    async pass(ms: number, step = 250) {
      for (let gone = 0; gone < ms; gone += step) {
        vi.advanceTimersByTime(step);
        await t.finishInProgressScheduledFunctions();
      }
    },
    view: (day: Id<"days">, more: { world?: string; visitor?: string; share?: string } = { visitor: ME }) =>
      t.query(api.days.view, { day, ...more }),
    /** The first sample, a minute after school has called: Leo has a fever. */
    async brokenDay() {
      const day = await t.mutation(api.days.start, { visitor: ME, sample: "parent" });
      await t.mutation(api.shocks.sample, { ...mine(day), shock: "fever" });
      return day;
    },
    /** A day of your own with one thing in it. */
    async ownDay(as: Pick<typeof t, "mutation"> = t, visitor = ME) {
      const day = await as.mutation(api.days.start, { visitor, midnight: Date.now() - 8 * HOUR });
      await as.mutation(api.levers.add, {
        day,
        visitor,
        title: "Call the bank",
        place: "home",
        start: 600,
        minutes: 20,
      });
      return day;
    },
    /** Ask for eight, and wait until they are there. */
    async plans(day: Id<"days">) {
      const ask = await t.mutation(api.ask.start, mine(day));
      for (let i = 0; i < 400; i++) {
        const seen = await t.query(api.ask.view, { ask, visitor: ME });
        if (seen.state !== "working") return seen;
        await app.pass(200, 100);
      }
      throw new Error("The agents never came back");
    },
  };
  return app;
}
export type App = ReturnType<typeof app>;

export const MODEL_URL = "http://model.test/v1";
/** Switch the model on. Convex hands every Node action a new environment, and only functions of the other kind keep the first. */
export function switchOnModel() {
  const first = process.env;
  vi.stubEnv("AGENT_MODEL", "pretend");
  process.env = { ...first, AGENT_BASE_URL: MODEL_URL };
  return () => {
    process.env = first;
    vi.unstubAllEnvs();
  };
}

/** What a refusal says to whoever was refused. */
export async function refusal(doing: Promise<unknown>): Promise<string> {
  try {
    await doing;
  } catch (error) {
    return String((error as { data?: unknown }).data ?? error);
  }
  return "nothing was refused";
}
