// One market in memory, with a hand on its clock.
import { register as registerLimiter } from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { register as registerWorlds } from "convex-elsewhere/test";
import { vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

// @ts-ignore Vitest fills this in.
const modules: Record<string, () => Promise<unknown>> = import.meta.glob("./**/*.*s");

export const ME = "visitor-one-0123456789", STRANGER = "visitor-two-0123456789";

export function market() {
  const t = convexTest(schema, modules);
  registerWorlds(t);
  registerLimiter(t);
  const market = {
    t,
    start: (visitor = ME) => t.mutation(api.cities.start, { visitor }),
    view: (city: Id<"cities">, world?: string) => t.query(api.cities.view, { city, world }),
    skipTo: (city: Id<"cities">, minute: number) => t.mutation(internal.cities.skipTo, { city, minute }),
    /** Let real time pass, a step at a time, and everything that falls due with it. */
    async pass(ms: number, step = 500) {
      for (let gone = 0; gone < ms; gone += step) {
        vi.advanceTimersByTime(step);
        await t.finishInProgressScheduledFunctions();
      }
    },
    /** The same, with somebody at the screen. */
    async watch(city: Id<"cities">, ms: number) {
      for (let gone = 0; gone < ms; gone += 20_000) {
        await t.mutation(api.cities.here, { city, visitor: ME });
        await market.pass(Math.min(20_000, ms - gone));
      }
    },
    /** Ask, and wait for the plans. */
    async ask(city: Id<"cities">, question: string) {
      return market.plans(await t.mutation(api.ask.start, { city, visitor: ME, question }));
    },
    async plans(ask: Id<"asks">) {
      for (let i = 0; i < 400; i++) {
        const seen = await t.query(api.ask.view, { ask });
        if (seen.state !== "thinking") return seen;
        await market.pass(100, 100);
      }
      throw new Error("The agents never came back");
    },
  };
  return market;
}
export type Market = ReturnType<typeof market>;

/** What a refusal says to the visitor. */
export const refusal = async (doing: Promise<unknown>): Promise<string> => {
  try {
    await doing;
  } catch (error) {
    return String((error as { data?: unknown }).data ?? error);
  }
  return "nothing was refused";
};
