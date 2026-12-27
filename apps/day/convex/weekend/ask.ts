// A toy for a real person. Whoever had it made sends the link themselves, so nobody gets anything from us. Behind it the toy says
// the words, and the answer is on the page of whoever asked the moment it is given. No account on either side: the link is the
// key, to this one question and to nothing else.
// elsewhere-ignore-file: a real answer is never part of a what if
import { DAY } from "@convex-dev/rate-limiter";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { QueryCtx } from "../_generated/server";
import { action, internalMutation, mutation, query } from "../_generated/server";
import { checkVisitor, newToken, refuse } from "../access";
import { atMost } from "../limits";
import { watched } from "../report";
import { toy } from "../schema";
import { ASK_CHARS } from "../sizes";
import { needsVoice, spoken } from "../talk/sound";
import { enter, seat } from "./door";
import { countVoice, soundsOf, TOYS_VOICES } from "./film";
import { BLUSHED, isRude } from "./polite";

const LASTS_MS = 7 * DAY;
const GONE = "This toy has gone home. Ask them to send another.";

const behind = (ctx: Pick<QueryCtx, "db">, token: string) =>
  ctx.db
    .query("weekendFilms")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();

/** What the other toy says for them. */
const aloudOf = ({ yes, says }: { yes: boolean; says: string }) => {
  if (!says) return yes ? "Yes!" : "Sorry, I can’t this time.";
  const end = /\p{P}$|\p{S}$/u.test(says) ? "" : ".";
  return `${yes ? "Yes!" : "Sorry, no."} ${says[0]!.toUpperCase()}${says.slice(1)}${end}`;
};

/** The link to the newest toy of this weekend. The same one, however often you ask for it. */
export const link = mutation({
  args: { ...seat, film: v.id("weekendFilms") },
  returns: v.string(),
  handler: async (ctx, { seat, film: id }) => {
    const { weekend, me } = await enter(ctx, seat);
    const film = await ctx.db.get("weekendFilms", id);
    if (me !== "mia" || film?.weekend !== weekend._id) refuse(GONE);
    if (film.token) return film.token;
    const token = newToken(),
      until = Date.now() + LASTS_MS;
    await ctx.db.patch("weekendFilms", id, { token, until });
    await ctx.scheduler.runAt(until, internal.weekend.film.wipeOne, { film: id });
    return token;
  },
});

const answer = v.union(v.null(), v.object({ yes: v.boolean(), says: v.string(), aloud: v.string() }));

/** For whoever opens the link, and for whoever sent it: is it open, and what did they say? */
export const view = query({
  args: { token: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      ...{ toy, says: v.string(), isOpened: v.boolean(), answer },
      url: v.union(v.string(), v.null()),
      voice: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx, { token }) => {
    const film = await behind(ctx, token);
    if (!film) return null;
    const { toy, says, answer } = film;
    return {
      ...{ toy, says, isOpened: !!film.isOpened, ...(await soundsOf(ctx, film)) },
      answer: answer ? { ...answer, aloud: aloudOf(answer) } : null,
    };
  },
});

export const open = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, { token }) => {
    const film = await behind(ctx, token);
    if (film && !film.isOpened) await ctx.db.patch("weekendFilms", film._id, { isOpened: true });
    return null;
  },
});

/** Yes or no, once, and a few words if they like. */
export const reply = mutation({
  args: { token: v.string(), yes: v.boolean(), says: v.string() },
  returns: v.null(),
  handler: async (ctx, { token, yes, says: given }) => {
    const film = (await behind(ctx, token)) ?? refuse(GONE);
    await atMost(ctx, "answerPerLetter", token, "One moment.");
    if (film.answer) refuse("They have your answer already.");
    const says = given.trim().replace(/\s+/g, " ");
    if (says.length > ASK_CHARS) refuse("That is too much for one breath. Make it one sentence.");
    if (isRude(says)) refuse(BLUSHED);
    await ctx.db.patch("weekendFilms", film._id, { isOpened: true, answer: { yes, says } });
    return null;
  },
});

export const count = internalMutation({
  args: { token: v.string(), visitor: v.string() },
  returns: v.object({ says: v.string(), toy }),
  handler: async (ctx, { token, visitor }) => {
    checkVisitor(visitor);
    const film = await behind(ctx, token);
    if (!film?.answer) refuse(GONE);
    await countVoice(ctx, visitor);
    // The other toy: it is somebody else who speaks.
    return { says: aloudOf(film.answer), toy: film.toy === "pink" ? ("blue" as const) : ("pink" as const) };
  },
});

/** Their answer, out loud. */
export const aloud = action({
  args: { token: v.string(), visitor: v.string() },
  returns: v.bytes(),
  handler: (ctx, args): Promise<ArrayBuffer> =>
    watched("weekend.ask", async () => {
      needsVoice();
      const { says, toy } = await ctx.runMutation(internal.weekend.ask.count, args);
      return await spoken(says, TOYS_VOICES[toy], "weekend.ask");
    }),
});
