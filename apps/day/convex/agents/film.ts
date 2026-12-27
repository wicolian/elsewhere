// A message with a face. On a day of your own a toy can ask the person by video: Hedra says the words of the letter aloud and
// moves the toy's mouth to them. The film waits on the page behind the link, above the same words, and the answer goes the
// same way as always. Half a minute of work, and nobody has to wait for it: the letter is out already.
// elsewhere-ignore-file: only a letter that is out for real gets a film
import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { env, internalAction, internalMutation, mutation, query } from "../_generated/server";
import type { ActionCtx, QueryCtx } from "../_generated/server";
import { enter, key, refuse } from "../access";
import { atMostForAll, atMost } from "../limits";
import { report } from "../report";
import { toy } from "../schema";
import { FILM_CHARS } from "../sizes";

const HEDRA = "https://api.hedra.com/v3";
type Toy = Infer<typeof toy>;
const VOICES = {
  blue: "voice_749ab338-4458-4283-a853-2a7d3b524dce",
  pink: "voice_84ebb574-9bc8-4f10-8a40-daed8a009931",
};
const ACTS =
  "A small toy person asks a friend for a favour, friendly and hopeful, with small nods. The small toy mouth opens and " +
  "closes clearly with the words. Blinks. Smooth plastic toy character, soft studio light. The background and camera stay still.";
const VOICE_MS = 25_000,
  FILM_MS = 150_000,
  LOOK_MS = 1_500;

/** Whether there is anybody to make a film. */
export const on = query({ args: {}, returns: v.boolean(), handler: async () => !!env.HEDRA_API_KEY });

/** The film of a letter, as long as it says what the letter says. */
export async function filmOf(ctx: Pick<QueryCtx, "db" | "storage">, letter: Id<"letters">, text: string) {
  const film = await ctx.db
    .query("films")
    .withIndex("by_letter", (q) => q.eq("letter", letter))
    .unique();
  if (!film || film.says !== text) return null;
  return { toy: film.toy, state: film.state, url: film.file ? await ctx.storage.getUrl(film.file) : null };
}

export const make = mutation({
  args: { letter: v.id("letters"), ...key, toy },
  returns: v.null(),
  handler: async (ctx, { letter: id, toy, ...who }) => {
    if (!env.HEDRA_API_KEY) refuse("There are no films here. Your message works without one.");
    const letter = (await ctx.db.get("letters", id)) ?? refuse("That message is gone.");
    const { day } = await enter(ctx, letter.day, who, "change");
    if (day.sample !== null) refuse("That is for a day of your own.");
    if (!letter.asks || letter.state !== "sent") refuse("There is nothing left to ask them.");
    const says = letter.text;
    if (says.length > FILM_CHARS) refuse("That is too much to say in a film. Send the message as it is.");
    const before = await ctx.db
      .query("films")
      .withIndex("by_letter", (q) => q.eq("letter", id))
      .unique();
    if (before && before.state !== "failed") return null;
    if (before) await ctx.db.delete("films", before._id);
    const instead = "Send the message as it is.";
    await atMostForAll(ctx, "film", day.account ?? day.visitor ?? "", {
      visitor: "Two films a day are all a toy can do.",
      all: "The toys have made all their films for today.",
      instead,
    });
    await atMost(ctx, "filmInAll", undefined, "The toys have made all their films.", instead);
    const film = await ctx.db.insert("films", { day: day._id, letter: id, toy, says, state: "making" });
    await ctx.scheduler.runAfter(0, internal.agents.film.shoot, { film, toy, says });
    return null;
  },
});

export const shoot = internalAction({
  args: { film: v.id("films"), toy, says: v.string() },
  handler: async (ctx, { film, toy, says }) => {
    const file = await filmed(ctx, toy, says);
    await ctx.runMutation(internal.agents.film.done, { film, file });
  },
});

/**
 * The toy says it, on film. Null when it could not, and somebody has heard of it then. With `sound` it says it in that voice,
 * and otherwise Hedra finds one.
 */
export async function filmed(
  ctx: Pick<ActionCtx, "storage">,
  toy: Toy,
  says: string,
  sound?: Blob | null,
): Promise<Id<"_storage"> | null> {
  try {
    const [voice, face] = await Promise.all([
      sound ? null : job("elevenlabs-flash-v2", { text: says, voice_id: VOICES[toy] }, VOICE_MS),
      faceOf(toy),
    ]);
    const audio = voice
      ? { source: "asset", asset_id: voice.asset_id }
      : { source: "url", url: await handed(sound!, "voice.mp3") };
    const made = await job(
      "hedra-avatar",
      {
        prompt: ACTS,
        start_image: { source: "url", url: face },
        audio,
        ...(voice ? { duration_ms: voice.duration_ms } : {}),
        aspect_ratio: "1:1",
        resolution: "540p",
      },
      FILM_MS,
    ).catch(async (error) => {
      // The voice is there already, so the toy still says it, only with its mouth shut.
      if (!voice) throw error;
      await report("agents.film", error);
      return voice;
    });
    const got = await fetch(made.url);
    if (!got.ok) throw new Error("no film");
    return await ctx.storage.store(await got.blob());
  } catch (error) {
    await report("agents.film", error);
    return null;
  }
}

export const done = internalMutation({
  args: { film: v.id("films"), file: v.union(v.id("_storage"), v.null()) },
  handler: async (ctx, { film, file }) => {
    // The day may be deleted by now, and then the film goes with it.
    const waits = await ctx.db.get("films", film);
    if (!waits) return void (file && (await ctx.storage.delete(file)));
    await ctx.db.patch("films", film, file ? { state: "ready", file } : { state: "failed" });
  },
});

type Made = { asset_id: string; url: string; duration_ms: number };
/** One piece of work at Hedra, from asking for it until it is there. */
async function job(model: string, input: object, patience: number): Promise<Made> {
  const until = Date.now() + patience;
  const { job_id } = await ask<{ job_id: string }>(`/models/${model}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ input }),
  });
  while (Date.now() < until) {
    await new Promise((wake) => setTimeout(wake, LOOK_MS));
    // It is paid for by now. One look that gets no answer is no reason to leave it there.
    const looked = await ask<{ status: string }>(`/jobs/${job_id}/status`).catch(() => null);
    if (looked?.status === "FAILED") break;
    if (looked?.status !== "COMPLETED") continue;
    const made = (await ask<{ outputs: Made[] }>(`/jobs/${job_id}`).catch(() => null))?.outputs[0];
    if (made) return made;
  }
  throw new Error(`${model} did not finish`);
}

/** Hedra only takes a picture or a sound that was handed to it. */
async function faceOf(toy: string): Promise<string> {
  const picture = await fetch(`${env.APP_ORIGIN}/talk/toy-${toy}.jpg`);
  if (!picture.ok) throw new Error("no toy");
  return await handed(await picture.blob(), "toy.jpg");
}

async function handed(file: Blob, name: string): Promise<string> {
  const body = new FormData();
  body.append("file", file, name);
  return (await ask<{ url: string }>("/files", { method: "POST", body })).url;
}

async function ask<Answer>(path: string, how: RequestInit & { headers?: Record<string, string> } = {}) {
  const answer = await fetch(HEDRA + path, {
    ...how,
    headers: { ...how.headers, authorization: `Bearer ${env.HEDRA_API_KEY}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!answer.ok) throw new Error(`hedra ${answer.status}`);
  return (await answer.json()) as Answer;
}
