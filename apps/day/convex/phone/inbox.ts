// What comes in from a phone. Photon may bring a text twice, late, or in the wrong order, so each one is written down
// first, once, with the time it was sent. A turn then reads whatever has not been read yet, and gives one answer.
// elsewhere-ignore-file: a text is no part of a day, so no plan has to remember it
import { needsPlan } from "day-rules";
import { v } from "convex/values";
import { asPhone, refuse } from "../access";
import { components, internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { keepPlan } from "../ask";
import { visited } from "../days";
import { agentsOf, isOpen } from "../desk";
import { GLANCE_MS, limiter } from "../limits";
import { lookAt, passOn, plansOf, promise, sentenceOf, toOffer } from "./news";
import { end, phoneIn, textsIn } from "./phones";
import { photon, plain, say } from "./photon";
import { listen } from "../words/read";
import { load } from "../rows";
import { dayLines, keptText, others } from "./wording";
import { meaningOf } from "./meaning";

/** Photon's message, as far as we look at it. Who sent it is in there too, and that is not looked at. */
type Incoming = { content?: { type?: string; text?: string }; timestamps?: { receivedAt?: string } };

/** In front of the component's own inbox. That one keeps what it gets, so it gets the id and not the message. */
export const arrive = internalMutation({
  args: {
    spaceId: v.string(),
    messageId: v.string(),
    platform: v.string(),
    message: v.any(),
    senderId: v.optional(v.string()),
    kind: v.optional(v.string()),
    triggersTurn: v.optional(v.boolean()),
    mode: v.optional(v.union(v.literal("immediate"), v.literal("collapse"))),
    debounceMs: v.optional(v.number()),
    onTurn: v.optional(v.string()),
  },
  returns: v.object({ deduped: v.boolean() }),
  handler: async (ctx, { message, ...rest }): Promise<{ deduped: boolean }> => {
    // Somebody is typing, or has read it, or it is a group.
    if (rest.triggersTurn === false || (rest.kind ?? "direct") !== "direct") return { deduped: false };
    const { spaceId: space, messageId } = rest;
    if (!(await limiter.limit(ctx, "textPerPhone", { key: space })).ok) {
      // Said once, or the answer would be as many texts as the question.
      if ((await limiter.limit(ctx, "hushPerPhone", { key: space })).ok)
        await say(ctx, space, "That is all I can read in one hour. Try again a little later.");
      return { deduped: false };
    }
    const { deduped } = await ctx.runMutation(components.photon.inbound.enqueue, {
      ...rest,
      message: { id: messageId },
    });
    if (deduped) return { deduped };
    const { content, timestamps } = message as Incoming;
    const sent = Date.parse(timestamps?.receivedAt ?? "");
    const at = Math.min(Number.isNaN(sent) ? Date.now() : sent, Date.now());
    const words = content?.type === "text" ? (content.text ?? "") : "";
    await ctx.db.insert("texts", { space, message: messageId, at, words, answer: null });
    return { deduped };
  },
});

const LOST = "Something went wrong on our side. Send that once more.";

/** Read what is new and answer it in one text. When another text comes before the answer is out, the answer is not lost. */
export const turn = internalMutation({
  args: { spaceId: v.string(), turnId: v.string(), messages: v.array(v.any()), carried: v.array(v.any()) },
  returns: v.null(),
  handler: async (ctx, { spaceId, turnId, carried }): Promise<null> => {
    const texts = await textsIn(ctx, spaceId);
    const again = new Set(carried.map(({ id }: { id: string }) => id));
    const answers = texts.flatMap(({ message, answer }) => (answer && again.has(message) ? [answer] : []));
    for (const { words, at } of mergeTexts(texts)) {
      // A step of its own: when it is refused halfway, nothing of it stays.
      const answer = await ctx
        .runMutation(internal.phone.inbox.act, { space: spaceId, words, at })
        .catch(sentence);
      if (answer) answers.push(answer);
    }
    const said = answers.join("\n\n");
    const last = texts.at(-1);
    for (const { _id } of texts.slice(0, -1)) await ctx.db.delete("texts", _id);
    if (last) await ctx.db.patch("texts", last._id, { words: null, answer: said || null });
    if (said) await photon.sendMessage(ctx, { spaceId, turnId, content: plain(said) });
    await photon.completeTurn(ctx, { spaceId, turnId });
    return null;
  },
});

function sentence(error: unknown): string {
  try {
    return sentenceOf(error);
  } catch {
    // Never the words themselves. They are somebody's day.
    console.error(`A text could not be answered: ${error instanceof Error ? error.name : "unknown"}`);
    return LOST;
  }
}

/** Trouble in two texts is one trouble. Of two numbers in a row, the last is the one they want. */
function mergeTexts(texts: Doc<"texts">[]): { words: string; at: number }[] {
  const all: { words: string; at: number; is: string }[] = [];
  for (const { words, at } of texts) {
    if (words === null) continue;
    const { is } = meaningOf(words),
      last = all.at(-1);
    if (last?.is === is && is === "trouble") Object.assign(last, { words: `${last.words}\n${words}`, at });
    else if (last?.is === is) Object.assign(last, { words, at });
    else all.push({ words, at, is });
  }
  return all;
}

/** Do what one text says. The answer is null when there is nothing to say yet, or nothing worth saying. */
export const act = internalMutation({
  args: { space: v.string(), words: v.string(), at: v.number() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { space, words, at }): Promise<string | null> => {
    const meaning = meaningOf(words);
    if (meaning.is === "code") return await link(ctx, space, meaning.code);
    const phone = await phoneIn(ctx, space);
    if (!phone) return await stranger(ctx, space);
    await ctx.db.patch("phones", phone._id, { at: Date.now() });
    await visited(ctx, phone.day);
    if (!words.trim()) return "I can only read words. Text me what happened.";
    switch (meaning.is) {
      case "number":
        return await choose(ctx, phone, meaning.number, at);
      case "more":
        return await more(ctx, phone);
      case "day":
        return dayLines(
          await load(ctx, (await ctx.db.get("days", phone.day))!),
          lookAt(phone),
          await isUnderstood(ctx, phone.day),
        );
      case "undo":
        return "A day that is kept stays kept, because people have their messages. Text me what is wrong with it instead.";
      case "hello":
        return `${HELLO} ${WAYS}`;
      case "nothing":
        return null;
      case "stop":
        await end(ctx, phone, null);
        return "Unlinked, and your number is deleted. Your day is still on its page.";
      case "trouble":
        return await trouble(ctx, phone, meaning.text);
    }
  },
});

const HELLO = "Text me what goes wrong, like: Leo has a fever. I send back days that still work.";
const WAYS = "Send day to see yours, or stop to unlink this phone.";

async function stranger(ctx: MutationCtx, space: string): Promise<string | null> {
  if (!(await limiter.limit(ctx, "strangerPerPhone", { key: space })).ok) return null;
  return "This phone is not linked to a day. Open your day in the browser and choose: Text it from your phone.";
}

/** The code proves that the day and the phone belong to the same person. It works once. */
async function link(ctx: MutationCtx, space: string, code: string): Promise<string | null> {
  const phone = await ctx.db
    .query("phones")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
  const before = await phoneIn(ctx, space);
  if (phone?.state !== "waiting") {
    if (before) return "This phone is linked already. Text me what goes wrong.";
    if (!(await limiter.limit(ctx, "strangerPerPhone", { key: space })).ok) return null;
    return "That code does not work any more. Get a new one on the page of your day.";
  }
  // One phone, one day. The day it texted for until now lets go of it.
  if (before) await end(ctx, before, null);
  await ctx.db.patch("phones", phone._id, { state: "linked", code: null, space, at: Date.now() });
  await visited(ctx, phone.day);
  return `Linked. ${HELLO} ${WAYS}`;
}

async function trouble(ctx: MutationCtx, phone: Doc<"phones">, text: string): Promise<null> {
  await photon.setSpaceTyping(ctx, { spaceId: phone.space! });
  const { things } = await load(ctx, (await ctx.db.get("days", phone.day))!);
  const was = things.map(({ key, start, state }) => ({ key, start, state }));
  // Before it is read, because the rules are done reading before the next line.
  await ctx.db.patch("phones", phone._id, { waits: "reading", offer: null, lead: null, was });
  return await listen(ctx, phone.day, asPhone(phone), text, things.length ? "trouble" : "day");
}

const MAKING = "I am still making them. They come in a moment.";

/** The trouble may have been told on the page. Then this is how they ask for the days here. */
async function nothingYet(ctx: MutationCtx, phone: Doc<"phones">): Promise<string | null> {
  const day = await load(ctx, (await ctx.db.get("days", phone.day))!);
  return needsPlan(day)
    ? await promise(ctx, phone, null)
    : (await isUnderstood(ctx, phone.day))
      ? "Your day works, so there is nothing to choose. Text me what goes wrong."
      : "I did not understand all of what went wrong, so I have no days to choose from yet. Say it in other words.";
}

async function more(ctx: MutationCtx, phone: Doc<"phones">): Promise<string | null> {
  if (phone.waits) return MAKING;
  if (!phone.offer) return await nothingYet(ctx, phone);
  const worlds = phone.offer.plans.map(({ world }) => world);
  const plans = await plansOf(ctx, phone.offer.ask);
  return others(worlds.flatMap((world) => plans.filter((plan) => plan.world === world)).map(toOffer));
}

/** Whether nothing of their last words is still open. */
const isUnderstood = async (ctx: MutationCtx, day: Doc<"phones">["day"]) =>
  (await ctx.db
    .query("readings")
    .withIndex("by_day", (q) => q.eq("day", day))
    .first()) === null;

async function choose(
  ctx: MutationCtx,
  phone: Doc<"phones">,
  number: number,
  at: number,
): Promise<string | null> {
  const { waits, offer } = phone;
  if (waits === "reading") return MAKING;
  const ask = waits ?? offer?.ask;
  if (!ask) return await nothingYet(ctx, phone);
  if (!isOpen(await ctx.db.get("asks", ask)))
    return await promise(ctx, phone, "The days you had are no longer open.");
  if (!offer) return MAKING;
  // It was on its way when these were sent, so it is about the ones before.
  if (at < offer.at + GLANCE_MS) return "Those are new days. Have a look first, then send the number again.";
  const chosen = offer.plans[number - 1];
  if (!chosen) return `There is no ${number}. Send a number from 1 to ${offer.plans.length}.`;
  const agent = (await agentsOf(ctx, offer.ask)).find(({ world }) => world === chosen.world);
  // The day has moved on since, and this plan with it. They have not seen what it says now.
  if (agent?.state !== "done" || agent.outcome?.shape !== chosen.shape)
    return await promise(ctx, phone, "That one has changed since I sent it.");
  try {
    return await ctx.runMutation(internal.phone.inbox.keep, { phone: phone._id, world: chosen.world });
  } catch (error) {
    return await promise(ctx, phone, sentenceOf(error));
  }
}

/** Keep a plan and pass its messages on, or leave everything as it was. */
export const keep = internalMutation({
  args: { phone: v.id("phones"), world: v.string() },
  returns: v.string(),
  handler: async (ctx, { phone: id, world }): Promise<string> => {
    const phone = (await ctx.db.get("phones", id))!;
    const result = await keepPlan(ctx, world, asPhone(phone), {});
    if (!result.ok) return refuse(`${result.clashes[0]!.says}, so that one does not fit any more.`);
    await ctx.db.patch("phones", id, { waits: null, lead: null, offer: null });
    return keptText({ ...(await passOn(ctx, phone)), yours: result.yours });
  },
});
