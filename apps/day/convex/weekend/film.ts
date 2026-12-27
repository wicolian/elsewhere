// The front page: your words, said by a toy, and then our Dad hears them and answers. Its voice is there in two seconds, and Hedra
// makes a film with that same voice meanwhile. The page plays both and passes the words on to him itself (`mouth.tell`), so a
// film that never comes takes nothing away from the game. A real person can get it too: `ask.ts`.
// elsewhere-ignore-file: a film is never part of a what if
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { env, internalAction, internalMutation, mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { checkVisitor, refuse } from "../access";
import { filmed } from "../agents/film";
import { atMost, atMostForAll } from "../limits";
import { toy } from "../schema";
import { ASK_CHARS } from "../sizes";
import { spoken } from "../talk/sound";
import { enter, find, seat } from "./door";
import { BLUSHED, isRude } from "./polite";

const STILL = "Dad still hears it.";
/** Made by ElevenLabs for everybody to use. They are no copies of real people. */
export const TOYS_VOICES = { pink: "cgSgspJ2msm6clMCkdW9", blue: "bIHbv24MWmeRgasZH58o" };

const filmsOf = (ctx: Pick<QueryCtx, "db">, weekend: Id<"weekends">) =>
  ctx.db.query("weekendFilms").withIndex("by_weekend", (q) => q.eq("weekend", weekend));

/** Where the film is and where the voice is, as far as they are there. */
export const soundsOf = async (ctx: Pick<QueryCtx, "storage">, { file, voice }: Doc<"weekendFilms">) => ({
  url: file ? await ctx.storage.getUrl(file) : null,
  voice: voice ? await ctx.storage.getUrl(voice) : null,
});

/** The newest film of this weekend. Only the one who had it made sees it here. */
export const last = query({
  args: seat,
  returns: v.union(
    v.null(),
    v.object({
      id: v.id("weekendFilms"),
      toy,
      says: v.string(),
      state: v.union(v.literal("making"), v.literal("ready"), v.literal("failed")),
      url: v.union(v.string(), v.null()),
      /** What it sounds like, long before there is a film. */
      voice: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx, { seat }) => {
    const found = await find(ctx, seat);
    if (found?.me !== "mia") return null;
    const film = await filmsOf(ctx, found.weekend._id).order("desc").first();
    if (!film) return null;
    const { _id: id, toy, says, state } = film;
    return { id, toy, says, state, ...(await soundsOf(ctx, film)) };
  },
});

export const make = mutation({
  args: { ...seat, visitor: v.string(), toy, says: v.string() },
  returns: v.id("weekendFilms"),
  handler: async (ctx, { seat, visitor, toy, says: given }) => {
    checkVisitor(visitor);
    if (!env.HEDRA_API_KEY) refuse("There are no films here.");
    const { weekend, me } = await enter(ctx, seat);
    if (me !== "mia") refuse("Only Mia can send a toy.");
    const says = given.trim().replace(/\s+/g, " ");
    if (!says) refuse("Say what the toy should ask.");
    if (says.length > ASK_CHARS) refuse("That is too much for one breath. Make it one sentence.");
    if (isRude(says)) refuse(BLUSHED);
    // A second tap is not a second film.
    const before = await filmsOf(ctx, weekend._id).order("desc").first();
    if (before?.state === "making" && before.says === says && before.toy === toy) return before._id;
    const isFilmed = await mayFilm(ctx, visitor);
    const film = await ctx.db.insert("weekendFilms", { weekend: weekend._id, toy, says, state: "making" });
    await ctx.scheduler.runAfter(0, internal.weekend.film.shoot, { film, toy, says, isFilmed });
    return film;
  },
});

/** Films cost money, and there is an end to them. With a voice of our own the toy still says it, only without a film. */
async function mayFilm(ctx: MutationCtx, visitor: string): Promise<boolean> {
  try {
    await atMostForAll(ctx, "film", visitor, {
      visitor: "Two films a day are all a toy can do.",
      all: "The toys have made all their films for today.",
      instead: STILL,
    });
    await atMost(ctx, "filmInAll", undefined, "The toys have made all their films.", STILL);
    return true;
  } catch (error) {
    if (!env.ELEVENLABS_API_KEY) throw error;
    await countVoice(ctx, visitor);
    return false;
  }
}

export const countVoice = (ctx: MutationCtx, visitor: string) =>
  atMostForAll(ctx, "speak", visitor, {
    visitor: "That is a lot of talking for one hour.",
    all: "The toys have talked all day.",
    instead: STILL,
  });

export const shoot = internalAction({
  args: { film: v.id("weekendFilms"), toy, says: v.string(), isFilmed: v.boolean() },
  handler: async (ctx, { film, toy, says, isFilmed }) => {
    const sound = env.ELEVENLABS_API_KEY
      ? await spoken(says, TOYS_VOICES[toy], "weekend.film").then(
          (bytes) => new Blob([bytes], { type: "audio/mpeg" }),
          // It is reported already, and Hedra has voices too.
          () => null,
        )
      : null;
    if (sound)
      await ctx.runMutation(internal.weekend.film.heard, { film, voice: await ctx.storage.store(sound) });
    const file = isFilmed ? await filmed(ctx, toy, says, sound) : null;
    await ctx.runMutation(internal.weekend.film.done, { film, file });
  },
});

export const heard = internalMutation({
  args: { film: v.id("weekendFilms"), voice: v.id("_storage") },
  handler: async (ctx, { film, voice }) => {
    if (!(await ctx.db.get("weekendFilms", film))) return void (await ctx.storage.delete(voice));
    await ctx.db.patch("weekendFilms", film, { voice });
  },
});

export const done = internalMutation({
  args: { film: v.id("weekendFilms"), file: v.union(v.id("_storage"), v.null()) },
  handler: async (ctx, { film, file }) => {
    // The weekend may be over by now, and then the film goes with it.
    if (!(await ctx.db.get("weekendFilms", film))) return void (file && (await ctx.storage.delete(file)));
    await ctx.db.patch("weekendFilms", film, file ? { state: "ready", file } : { state: "failed" });
  },
});

async function wipe(ctx: MutationCtx, { _id, file, voice }: Doc<"weekendFilms">) {
  for (const one of [file, voice]) if (one) await ctx.storage.delete(one);
  await ctx.db.delete("weekendFilms", _id);
}

/** All but those that a real person may still open. Those go by themselves. */
export async function wipeFilms(ctx: MutationCtx, weekend: Id<"weekends">) {
  for (const film of await filmsOf(ctx, weekend).collect())
    if ((film.until ?? 0) <= Date.now()) await wipe(ctx, film);
}

export const wipeOne = internalMutation({
  args: { film: v.id("weekendFilms") },
  handler: async (ctx, { film }) => {
    const found = await ctx.db.get("weekendFilms", film);
    if (found) await wipe(ctx, found);
  },
});
