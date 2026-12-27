// The front page: your words, said by a toy on film, and then our Dad hears them and answers. The page plays the film and passes
// the words on to him itself (`mouth.tell`), so a film that never comes takes nothing away from the game.
// elsewhere-ignore-file: a film is never part of a what if
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { env, internalAction, internalMutation, mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { checkVisitor, refuse } from "../access";
import { filmed } from "../agents/film";
import { atMost, atMostForAll } from "../limits";
import { toy } from "../schema";
import { ASK_CHARS } from "../sizes";
import { enter, find, seat } from "./door";

const STILL = "Dad still hears it.";

const filmsOf = (ctx: Pick<QueryCtx, "db">, weekend: Id<"weekends">) =>
  ctx.db.query("weekendFilms").withIndex("by_weekend", (q) => q.eq("weekend", weekend));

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
    }),
  ),
  handler: async (ctx, { seat }) => {
    const found = await find(ctx, seat);
    if (found?.me !== "mia") return null;
    const film = await filmsOf(ctx, found.weekend._id).order("desc").first();
    if (!film) return null;
    const { _id: id, toy, says, state, file } = film;
    return { id, toy, says, state, url: file ? await ctx.storage.getUrl(file) : null };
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
    // A second tap is not a second film.
    const before = await filmsOf(ctx, weekend._id).order("desc").first();
    if (before?.state === "making") return before._id;
    await atMostForAll(ctx, "film", visitor, {
      visitor: "Two films a day are all a toy can do.",
      all: "The toys have made all their films for today.",
      instead: STILL,
    });
    await atMost(ctx, "filmInAll", undefined, "The toys have made all their films.", STILL);
    const film = await ctx.db.insert("weekendFilms", { weekend: weekend._id, toy, says, state: "making" });
    await ctx.scheduler.runAfter(0, internal.weekend.film.shoot, { film, toy, says });
    return film;
  },
});

export const shoot = internalAction({
  args: { film: v.id("weekendFilms"), toy, says: v.string() },
  handler: async (ctx, { film, toy, says }) => {
    const file = await filmed(ctx, toy, says);
    await ctx.runMutation(internal.weekend.film.done, { film, file });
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

export async function wipeFilms(ctx: MutationCtx, weekend: Id<"weekends">) {
  for (const { _id, file } of await filmsOf(ctx, weekend).collect()) {
    if (file) await ctx.storage.delete(file);
    await ctx.db.delete("weekendFilms", _id);
  }
}
