// What a person gets from a letter: a page about their part of the day, and a way to say yes or no. The link is all they
// need, and all it opens.
import { answersFirst, clock } from "day-rules";
import { v } from "convex/values";
import { onlyForReal, refuse } from "./access";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { filmOf } from "./agents/film";
import { tellPlans } from "./desk";
import { internalMutation, mutation, query } from "./elsewhere";
import { letGo } from "./letters";
import type { Ctx } from "./letters";
import { atMost } from "./limits";
import { titlesOf } from "./same";
import { NOTE_CHARS, PEOPLE_KEPT } from "./sizes";
import { rowsOf } from "./rows";

const OLD_LINK = "This link is old. Ask whoever sent it for a new one.";

async function letterOf(ctx: Pick<QueryCtx, "db">, token: string) {
  const reply = await ctx.db
    .query("replies")
    .withIndex("by_token", (q) => q.eq("token", token))
    .unique();
  const letter = reply && (await ctx.db.get("letters", reply.letter));
  const day = letter && (await ctx.db.get("days", letter.day));
  return day ? { letter, day } : refuse(OLD_LINK);
}

export const view = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    onlyForReal(ctx);
    const { letter, day } = await letterOf(ctx, token);
    const [people, things] = await Promise.all([
      rowsOf(ctx, "people", day._id),
      rowsOf(ctx, "things", day._id),
    ]);
    return {
      to: people.find(({ key }) => key === letter.to)?.name ?? "",
      text: letter.text,
      asks: letter.asks,
      state: letter.state,
      note: letter.note,
      partly: letter.cant !== undefined,
      refused: titlesOf(things, letter.cant),
      film: day.sample === null ? await filmOf(ctx, letter._id, letter.text) : null,
      from: day.from ?? null,
      midnight: day.midnight,
      sample: day.sample !== null,
      /** What is different for them. An old letter does not know, and then it is all of what it is about. */
      shows: letter.shows ?? null,
      // Only what the letter is about, and of that only what this person needs to know.
      things: things
        .filter(({ key }) => letter.about.includes(key))
        .map((thing) => {
          const { key, title, place, where, start, end, state, doer } = thing;
          return {
            key,
            title,
            place,
            where,
            start,
            end,
            state,
            yours: doer === letter.to,
            needsYou: needs(thing, letter.to),
          };
        }),
    };
  },
});

/** It cannot go ahead without them. */
const needs = ({ state, doer, with: others }: Doc<"things">, who: string) =>
  state === "on" && (doer === who || others.includes(who));

export const answer = mutation({
  args: {
    token: v.string(),
    answer: v.union(v.literal("yes"), v.literal("no")),
    note: v.optional(v.string()),
    /** Which part they can't do, when they are asked for several things. The rest of a no is a yes. */
    cant: v.optional(v.array(v.string())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    onlyForReal(ctx);
    const { letter } = await letterOf(ctx, args.token);
    await atMost(ctx, "answerPerLetter", letter._id, "That was quick.");
    const note = args.note?.trim() || null;
    if (note && note.length > NOTE_CHARS) refuse(`Keep the note under ${NOTE_CHARS} letters.`);
    if (letter.state === args.answer) return null;
    if (letter.state === "replaced") refuse("This has changed since. There is a newer message for you.");
    if (args.answer === "no" && !letter.asks)
      refuse("You don't have to do anything. This is only so you know.");
    // Something may come up after a yes. After a no, the other person has long looked for another way.
    const isOff = letter.state === "yes" && letter.asks && args.answer === "no";
    if (letter.state !== "sent" && !isOff) refuse("You have answered this already.");
    if (args.cant && !args.cant.some((thing) => letter.about.includes(thing)))
      refuse("Say which part you can't do.");
    await take(ctx, letter, args.answer, note, args.cant);
    return null;
  },
});

/**
 * An answer is a new fact. After a no, this person cannot do these things, and the day has to be put right again. `cant` is
 * the part a no is about, when it is not about everything.
 */
async function take(
  ctx: Ctx,
  letter: Doc<"letters">,
  answer: "yes" | "no",
  note: string | null,
  cant?: string[],
) {
  const [people, things, blocks] = await Promise.all([
    rowsOf(ctx, "people", letter.day),
    rowsOf(ctx, "things", letter.day),
    rowsOf(ctx, "blocks", letter.day),
  ]);
  // Only what is still theirs: you may have changed your mind while they were thinking.
  const isTyped = (await ctx.db.get("days", letter.day))?.friend !== undefined,
    isDriver = (thing: Doc<"things">) => isTyped && thing.ride === letter.to && !needs(thing, letter.to),
    about = things.filter(({ key }) => letter.about.includes(key)),
    theirs = about.filter((thing) => needs(thing, letter.to) || isDriver(thing));
  // The owner of the dog is asked for another hour, and is not at the bath.
  const isBeside = isTyped && !theirs.length,
    asked = isBeside ? about : theirs;
  const refused =
    answer === "no" && letter.asks ? asked.filter(({ key }) => !cant || cant.includes(key)) : [];
  const isPart = refused.length > 0 && refused.length < asked.length;
  await ctx.db.patch("letters", letter._id, {
    state: answer,
    note,
    ...(isPart ? { cant: refused.map(({ key }) => key) } : {}),
  });
  await ctx.scheduler.runAfter(0, internal.phone.news.answered, { letter: letter._id });
  const row = refused.length ? await ctx.db.get("days", letter.day) : null;
  // Leo is still ill, whoever has said no since.
  const because = row?.wrongBy ? row.because : (row?.wrong ?? undefined);
  const { name, role } = people.find(({ key }) => key === letter.to) ?? { name: "They", role: "adult" };
  for (const thing of refused) {
    const why = `${name} said no.`;
    // A business has no day of its own to block. It just does not work out.
    if (role === "desk") await ctx.db.patch("things", thing._id, { stuck: why });
    else if (isBeside)
      await ctx.db.patch("things", thing._id, {
        state: "on",
        stuck: `${name} said no to ${thing.state === "on" ? clock(thing.start) : "that"}.`,
      });
    else {
      if (isDriver(thing))
        await ctx.db.patch("things", thing._id, { ride: undefined, stuck: `${name} can't drive you there.` });
      const key = `no-${letter.to}-${thing.key}-${blocks.length}`;
      await ctx.db.insert("blocks", {
        day: letter.day,
        key,
        who: letter.to,
        from: thing.start,
        until: thing.end,
        where: null,
        why,
        about: thing.key,
      });
    }
    await ctx.db.patch("days", letter.day, {
      wrong: letter.ifNo?.find((one) => one.thing === thing.key)?.says ?? why,
      wrongBy: letter._id,
      because,
    });
    await remember(ctx, letter.day, name, thing.title);
  }
  // Nobody can want it to stay with whoever has just said no.
  const day = refused.length ? await ctx.db.get("days", letter.day) : null;
  const wishes = day?.wishes?.flatMap((one) => {
    const thing = one.kind === "keep" && refused.find(({ key }) => key === one.thing);
    return thing ? withoutTheirs(one, thing.doer === letter.to) : [one];
  });
  if (wishes) await ctx.db.patch("days", letter.day, { wishes });
  if (refused.length) await tellPlans(ctx, letter.day);
  else if (letter.asks) await letGo(ctx, letter.day);
}

type Stays = Extract<NonNullable<Doc<"days">["wishes"]>[number], { kind: "keep" }>;
/** Who it is with goes by whoever does it, and its hour and place by everybody else in it. */
function withoutTheirs(wish: Stays, isDoer: boolean): Stays[] {
  const what = wish.what.filter((one) => (isDoer ? one !== "who" : one === "who" || one === "today"));
  return what.length ? [{ ...wish, what }] : [];
}

/** Somebody with an account does not have to ask the same person the same thing twice. */
async function remember(ctx: Ctx, id: Id<"days">, name: string, title: string) {
  const account = (await ctx.db.get("days", id))?.account;
  if (!account) return;
  const known = (
    await ctx.db
      .query("contacts")
      .withIndex("by_account", (q) => q.eq("account", account))
      .take(PEOPLE_KEPT)
  ).find((one) => one.name.toLowerCase() === name.toLowerCase());
  if (known && !known.saidNo.includes(title))
    await ctx.db.patch("contacts", known._id, { saidNo: [title, ...known.saidNo].slice(0, 20) });
}

/** So long the app waits for you to answer for somebody: the first time, once somebody has said no, and with their page open. */
const FIRST = 45_000,
  AGAIN = 20_000,
  OPEN = 3 * 60_000;

/**
 * On a sample day the app plays the people, and the page says so. They answer within seconds. Only one of them waits for
 * you: you get their phone, and may answer in their place. When you don't, they say no, because that is what a day is like.
 */
export const play = internalMutation({
  args: { letter: v.id("letters") },
  handler: async (ctx, args) => {
    const letter = await ctx.db.get("letters", args.letter);
    if (!letter?.asks) return;
    const [all, people] = await Promise.all([
      rowsOf(ctx, "letters", letter.day),
      rowsOf(ctx, "people", letter.day),
    ]);
    const waiting = all.filter((one) => one.asks && one.state === "sent");
    const things = await rowsOf(ctx, "things", letter.day);
    const first = answersFirst(
      { people, things },
      all.filter(({ state, waits }) => !waits && UNDERWAY.has(state)),
    );
    if (first?._id === letter._id && !waiting.some(({ waits }) => waits))
      return void (await waitFor(ctx, letter, all.some(({ state }) => state === "no") ? AGAIN : FIRST));
    await ctx.scheduler.runAfter(1_500 + 1_200 * waiting.length, internal.replies.playAnswer, args);
  },
});

/** Not answered, and perhaps not even there yet: the letters of one plan leave one by one. */
const UNDERWAY = new Set<Doc<"letters">["state"]>(["held", "sending", "sent"]);

async function waitFor(ctx: Ctx, { _id: letter }: Doc<"letters">, ms: number) {
  await ctx.db.patch("letters", letter, { waits: Date.now() + ms });
  await ctx.scheduler.runAfter(ms, internal.replies.playAnswer, { letter });
}

export const playAnswer = internalMutation({
  args: { letter: v.id("letters") },
  handler: async (ctx, args) => {
    const letter = await ctx.db.get("letters", args.letter);
    // Somebody is still thinking about it, and there is a later turn for that.
    if (letter?.state !== "sent" || (letter.waits ?? 0) > Date.now()) return;
    const all = await rowsOf(ctx, "letters", letter.day);
    const busy = letter.waits !== undefined && !all.some(({ state }) => state === "no");
    await take(ctx, letter, busy ? "no" : "yes", busy ? "Sorry, I am stuck here until later." : null);
  },
});

/** Somebody has a made-up person's page open, so the app does not answer over their head. */
export const open = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, { token }) => {
    onlyForReal(ctx);
    const { letter, day } = await letterOf(ctx, token);
    const isTheirs = day.sample !== null && letter.asks && letter.state === "sent";
    if (isTheirs && (letter.waits ?? 0) < Date.now() + OPEN / 2) await waitFor(ctx, letter, OPEN);
    return null;
  },
});
