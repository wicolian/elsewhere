"use node";
// One question to somebody who understands people, and one answer in a fixed form. What is asked is in `day-rules/src/friend`.
// The day somebody typed is read like this, and so is what they tell later. See `agents/friends.ts` for the plans.
import { Agent } from "@mastra/core/agent";
import { noopLogger } from "@mastra/core/logger";
import { asFriend, beginningsOf, HOW_TO_BEGIN, HOW_TO_READ, TOLD_MORE, toldAgain } from "day-rules";
import { ASK_TWICE_MS, THOUGHT_MS, TOKENS_PER_FRIEND, TOKENS_PER_WAY, TOKENS_TO_THINK } from "../limits";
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
  const { patience: _, name: __, effort, ...config } = model;
  const mind = new Agent({ id, name: "A friend", instructions, model: config, maxRetries: 1 });
  // No log: it quotes what a provider complains about, and that may quote the day.
  mind.__setLogger(noopLogger);
  const time = AbortSignal.timeout(Math.max(1_000, Math.round(until - Date.now())));
  const { text, totalUsage } = await mind.generate(told, {
    maxSteps: 1,
    modelSettings: { maxOutputTokens: tokens + (effort ? TOKENS_TO_THINK : 0), temperature: 0 },
    abortSignal: over ? AbortSignal.any([time, over]) : time,
    ...howWeAsk(model),
  });
  return { written: text, spent: costOf(totalUsage) };
}

/** Left out where nobody has set one up. Then the day is read as `careful.ts` always did. The day hangs on it, and
 * so does which of the eight ways comes first: one that is only quick sends Lupe at two, who works until three. */
export const friendModel = async (): Promise<Model | null> =>
  process.env.FRIEND_MODEL ? await theModel(process.env.FRIEND_MODEL) : null;
/**
 * The same one with a moment to think, for the two questions that everything hangs on: what is this day, and which way comes
 * first. At once it says that he can't get up without the lift, and forgets that he has to get down first.
 */
export const thoughtful = async (quick: Model): Promise<Model> =>
  (process.env.FRIEND_THINKS && (await theModel(process.env.FRIEND_THINKS))) || quick;

/** So much of the time is left for the other reader, when this one has nothing to say. */
const SPARE_MS = 3_000;
/** Where the eight begin is thought of while the day is read, and is there first. Nobody waits longer than this for it. */
const BEGIN_MS = 1_500;
/** The whole answer as it was written, or null when somebody else has to read it. A sample day is told by the rules, word for word. */
export async function asAFriend(
  { text, day, asked, latest }: Job,
  isSample: boolean,
): Promise<(Written & { eight: string[] | null }) | null> {
  const quick = isSample ? null : await friendModel();
  if (!quick) return null;
  const model = await thoughtful(quick);
  const more = [JSON.stringify(toldAgain(day)), "What they say now:", text];
  const question: Question = {
    ...{ id: "read-as-a-friend", instructions: HOW_TO_READ, tokens: TOKENS_PER_FRIEND },
    told: day.things.length ? [TOLD_MORE, ...more].join("\n\n") : text,
    until: (latest ?? asked + 20_000) - SPARE_MS,
  };
  const over = new AbortController();
  const ask = async (one: Model) => {
    const answer = await askAFriend(one, question, over.signal);
    if (!asFriend(answer.written)) throw new Error("There is no day in what they wrote.");
    return answer;
  };
  const begin = askAFriend(
    model,
    {
      ...{ ...question, id: "where-to-begin", instructions: HOW_TO_BEGIN, tokens: TOKENS_PER_WAY },
      told: day.things.length ? more.join("\n\n") : text,
    },
    over.signal,
  ).catch(() => null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const first = ask(model),
    // Now and then one takes long, or writes nonsense. Then the same is asked again, next to it.
    second = new Promise<void>((go) => {
      timer = setTimeout(go, model.effort === quick.effort ? ASK_TWICE_MS + 1_500 : THOUGHT_MS);
      first.catch(() => go());
    }).then(async () => {
      const other = await theModel(process.env.SECOND_READER ?? process.env.READER_MODEL);
      return ask(other ?? quick);
    });
  try {
    const { written, spent } = await Promise.any([first, second]);
    const eight = await Promise.race([
      begin,
      new Promise<null>((done) => setTimeout(() => done(null), BEGIN_MS)),
    ]);
    return {
      written,
      spent: spent + (eight?.spent ?? 0),
      eight: eight && beginningsOf(eight.written),
    };
  } catch (error) {
    await report("hear.friend", error instanceof AggregateError ? error.errors[0] : error);
    return null;
  } finally {
    clearTimeout(timer);
    over.abort();
  }
}
