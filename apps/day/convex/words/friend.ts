"use node";
// One question to somebody who understands people, and one answer in a fixed form. What is asked is in `day-rules/src/friend`.
// The day somebody typed is read like this, and so is what they tell later. See `agents/friends.ts` for the plans.
import { Agent } from "@mastra/core/agent";
import { noopLogger } from "@mastra/core/logger";
import { asFriend, HOW_TO_READ, TOLD_MORE, toldAgain } from "day-rules";
import { ASK_TWICE_MS, TOKENS_PER_FRIEND } from "../limits";
import { report } from "../report";
import { costOf, howWeAsk, theModel } from "../think";
import type { Model } from "../think";
import type { Job } from "./careful";

export type Question = { id: string; instructions: string; told: string; tokens: number; until: number };
export type Written = { written: string; spent: number };

export async function askAFriend(
  model: Model,
  { id, instructions, told, tokens, until }: Question,
  over?: AbortSignal,
): Promise<Written> {
  const { patience: _, name: __, ...config } = model;
  const mind = new Agent({ id, name: "A friend", instructions, model: config, maxRetries: 1 });
  // No log: it quotes what a provider complains about, and that may quote the day.
  mind.__setLogger(noopLogger);
  const time = AbortSignal.timeout(Math.max(1_000, Math.round(until - Date.now())));
  const { text, totalUsage } = await mind.generate(told, {
    maxSteps: 1,
    modelSettings: { maxOutputTokens: tokens, temperature: 0 },
    abortSignal: over ? AbortSignal.any([time, over]) : time,
    ...howWeAsk(model),
  });
  return { written: text, spent: costOf(totalUsage) };
}

/** Left out where nobody has set one up. Then the day is read as `careful.ts` always did. It thinks for the eight, so it is quick. */
export const friendModel = async (): Promise<Model | null> =>
  process.env.FRIEND_MODEL ? await theModel(process.env.FRIEND_MODEL) : null;
/** Who reads the day, and says which of the eight ways is the best. Everything else hangs on that, so it may be a wiser one. */
export const wiseModel = async (): Promise<Model | null> =>
  process.env.WISE_MODEL ? await theModel(process.env.WISE_MODEL) : await friendModel();

/** So much of the time is left for the other reader, when this one has nothing to say. */
const SPARE_MS = 3_000;
/** A wiser one needs longer, and the quick one that is asked next to it then needs four seconds. */
const WISE_MS = 8_500;
/** The whole answer as it was written, or null when somebody else has to read it. A sample day is told by the rules, word for word. */
export async function asAFriend(
  { text, day, asked, latest }: Job,
  isSample: boolean,
): Promise<Written | null> {
  const model = isSample ? null : await wiseModel();
  if (!model) return null;
  const question: Question = {
    ...{ id: "read-as-a-friend", instructions: HOW_TO_READ, tokens: TOKENS_PER_FRIEND },
    told: day.things.length
      ? [TOLD_MORE, JSON.stringify(toldAgain(day)), "What they say now:", text].join("\n\n")
      : text,
    until: (latest ?? asked + 20_000) - SPARE_MS,
  };
  const over = new AbortController();
  const ask = async (one: Model) => {
    const answer = await askAFriend(one, question, over.signal);
    if (!asFriend(answer.written)) throw new Error("There is no day in what they wrote.");
    return answer;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const first = ask(model),
    // Now and then one takes long, or writes nonsense. Then the same is asked again, next to it.
    second = new Promise<void>((go) => {
      timer = setTimeout(go, process.env.WISE_MODEL ? WISE_MS : ASK_TWICE_MS + 1_500);
      first.catch(() => go());
    }).then(async () => {
      const quick = process.env.WISE_MODEL ? await friendModel() : await theModel(process.env.READER_MODEL);
      return ask(quick ?? model);
    });
  try {
    return await Promise.any([first, second]);
  } catch (error) {
    await report("hear.friend", error instanceof AggregateError ? error.errors[0] : error);
    return null;
  } finally {
    clearTimeout(timer);
    over.abort();
  }
}
