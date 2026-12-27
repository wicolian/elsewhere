"use node";
// A server that has just been started runs everything for the first time, and that takes ten times as long as the second time.
// So it goes through all of it once while nobody waits: eight planners, a model that is only pretended and runs right here,
// and the comparing. No row is read or written, no model is paid, and nothing is told to anybody.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { further, isOutdone, outdoing, plan as byRules, TEMPERS, trueWay, truer } from "day-rules";
import type { Id } from "../_generated/dataModel";
import type { ActionCtx } from "../_generated/server";
import { OFF, wakeTrace } from "../trace";
import { plan } from "./planner";
import { getReady, readyDays } from "./ready";

const PATIENCE_MS = 10_000;
let isDone = false;
export async function rehearse(): Promise<void> {
  getReady();
  if (isDone) return;
  isDone = true;
  const model = await pretended();
  try {
    await Promise.all([wakeTrace(), eightPlanners(model.url)]);
  } catch (error) {
    // Then the first visitor waits a little longer. That is all it is for.
    console.warn(`No rehearsal: ${error instanceof Error ? error.name : "unknown error"}`);
  } finally {
    model.close();
  }
}

async function eightPlanners(url: string) {
  const day = readyDays()[0]!;
  const all = TEMPERS.map(({ key }) => ({ key, day: byRules(day, key).day }));
  await Promise.all(
    TEMPERS.map((temper, i) => {
      // Somebody else's plan, so that they are told what is missing in it, as it goes on most days.
      const made = all[(i + 1) % all.length]!.day;
      const copy = {
        runMutation: async (_: unknown, { pulls }: { pulls: unknown[] }) => ({
          ...{ says: pulls.map(() => "Done."), day: made, works: true },
        }),
      } as unknown as ActionCtx;
      const job = {
        agent: temper.key as unknown as Id<"agents">,
        lease: "",
        temper: temper.key,
        others: null,
      };
      return plan(
        copy,
        { day, taken: [], jobs: [job], isSample: true, startedAt: 0 },
        job,
        { providerId: "own", modelId: "pretended", url, apiKey: "none", patience: PATIENCE_MS },
        { turns: 0 },
        { ...OFF, isOn: true },
      );
    }),
  );
  for (const [i, temper] of TEMPERS.entries()) {
    const others = all.filter((one) => one.key !== temper.key).map((one) => one.day);
    truer(day, others[i % others.length]!, temper);
    further(day, temper, others);
    trueWay(day, temper, others);
    isOutdone(day, all[i]!, all);
    outdoing(day, all[i]!, all);
  }
}

/** Says the same to everybody: put the dentist off. */
async function pretended() {
  const call = { name: "later", arguments: JSON.stringify({ thing: "dentist" }) };
  const answer = JSON.stringify({
    ...{ id: "pretended", object: "chat.completion", created: 0, model: "pretended" },
    choices: [
      {
        ...{ index: 0, finish_reason: "tool_calls" },
        message: {
          role: "assistant",
          content: "",
          tool_calls: [{ id: "one", type: "function", function: call }],
        },
      },
    ],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  });
  const server = createServer((asked, answered) => {
    asked.resume().on("end", () => {
      answered.setHeader("content-type", "application/json").end(answer);
    });
  });
  await new Promise<void>((ready, failed) => {
    server.once("error", failed).listen(0, "127.0.0.1", ready);
  });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
