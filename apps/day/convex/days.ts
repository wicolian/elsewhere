// A day: make one, look at it, be there, give out a link, delete it.
// Only `view` works inside a plan. The others use Convex's own builders: no plan has to remember how things were before a
// day began, and what is deleted should not live on in the memory of one.
import {
  arriveLate,
  choiceIn,
  leaveOut,
  needsPlan,
  needsTrust,
  SAMPLES,
  trusting,
  withFriend,
  withoutWish,
} from "day-rules";
import type { Day } from "day-rules";
import { v } from "convex/values";
import { filmOf } from "./agents/film";
import { accountOf, checkVisitor, enter, key, newToken, refuse } from "./access";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { query } from "./elsewhere";
import { atMostForAll } from "./limits";
import { load, rowsOf, save } from "./rows";
import { NAME_CHARS } from "./sizes";
import { titlesOf } from "./same";
import { contactsIn, openAsk, readingOf } from "./desk";
import { stopAsk } from "./agents/copies";
import { decided } from "./words/read";
import { drop } from "./sweep";

/** What somebody told us about others, and what a plan wants to write to them, is for whoever owns the day. */
const withoutNotes = ({ friend, ...day }: Day): Day => ({
  ...day,
  ...(friend
    ? { friend: { problem: friend.problem, plans: [], ...(friend.fine ? { fine: friend.fine } : {}) } }
    : {}),
  people: day.people.map(({ note: _, ...one }) => one),
  things: day.things.map(({ tells: _, way: __, ...one }) => one),
});

const HOUR = 3_600_000;
/** A visit is written down once in a while, not with every ping. */
const VISIT_MS = HOUR / 4;

export const EMPTY: Day = {
  minute: 0,
  travel: 20,
  wrong: null,
  things: [],
  blocks: [],
  people: [{ key: "you", name: "You", role: "you", side: "home", ink: 0 }],
};

export function checkMidnight(midnight: number, now: number) {
  if (!(midnight >= now - 36 * HOUR && midnight <= now + 8 * 24 * HOUR))
    refuse("A day can be today or in the week ahead.");
}

/** A new row, and everything in it. */
export async function begin(
  ctx: MutationCtx,
  row: Pick<Doc<"days">, "visitor" | "account" | "sample" | "midnight">,
  full: Day,
): Promise<Doc<"days">> {
  const id = await ctx.db.insert("days", {
    ...row,
    share: null,
    travel: EMPTY.travel,
    wrong: null,
    shocks: [],
  });
  const day = (await ctx.db.get("days", id))!;
  await save(ctx, day, { ...EMPTY, people: [] }, full);
  return day;
}

// elsewhere-ignore: nobody has a plan yet for a day that is only just there
export const start = mutation({
  args: { visitor: v.string(), sample: v.optional(v.string()), midnight: v.optional(v.number()) },
  returns: v.id("days"),
  handler: async (ctx, args) => {
    checkVisitor(args.visitor);
    const sample =
      args.sample === undefined
        ? null
        : (SAMPLES.find((one) => one.key === args.sample) ?? refuse("There is no such sample day."));
    await atMostForAll(ctx, "day", args.visitor, {
      visitor: "That is a lot of new days.",
      all: "That is all the new days we can start today.",
    });
    const now = Date.now();
    // A sample is always at the same minute of the morning when you arrive.
    const midnight = sample
      ? now - sample.day.minute * 60_000
      : (args.midnight ?? refuse("Say when your day began."));
    checkMidnight(midnight, now);
    // A sample belongs to the browser that opened it, also when somebody is signed in. It is not one of your days.
    const account = sample ? null : await accountOf(ctx);
    const { _id: day } = await begin(
      ctx,
      { visitor: account ? null : args.visitor, account, sample: sample?.key ?? null, midnight },
      sample?.day ?? EMPTY,
    );
    if (!account) await ctx.db.insert("visits", { day, at: now });
    return day;
  },
});

/** Everything on the screen about one day, for real or in a plan. */
export const view = query({
  args: { day: v.string(), ...key },
  handler: async (ctx, { day: id, ...who }) => {
    const { day: row, owner } = await enter(ctx, id, who, "see");
    const letters = (await rowsOf(ctx, "letters", row._id)).filter(({ state }) => state !== "unneeded");
    const sample = SAMPLES.find((one) => one.key === row.sample);
    const words = owner && !ctx.world ? await readingOf(ctx, row._id) : null;
    const kept = owner && !ctx.world ? await contactsIn(ctx, row) : [];
    const reach = new Map(
      kept.flatMap(({ key, contact: { phone, email } }) =>
        phone || email ? [[key, { phone, email }] as const] : [],
      ),
    );
    const day = await load(ctx, row);
    const { wishes: _, troubles: __, ...rest } = day,
      forGuests: Day = withoutNotes(rest);
    return {
      /** With `wishes`, what they ask of every plan. Not for guests: "Not Dad" may be read by Dad. Nor is `troubles`, in their own words. */
      day: owner ? day : forGuests,
      /** Whether eight plans are any use: something does not work, or is not what they asked for. */
      needsPlan: needsPlan(day),
      midnight: row.midnight,
      owner,
      sample: sample ? { key: sample.key, name: sample.name, says: sample.says } : null,
      /** What can go wrong with this sample, and has not yet. */
      troubles: (sample?.shocks ?? [])
        .filter((shock) => !row.shocks.includes(shock.key))
        .map((shock) => ({ key: shock.key, says: shock.says })),
      shared: owner && row.share !== null,
      /** Words of yours are being read right now, and what could not be made out of the last ones. */
      reading: words?.text != null,
      unsure: words?.unsure ?? [],
      /** What we have to ask before the day can be right, with the answers ready to tap. Two at most. */
      questions: (words?.questions ?? []).map(({ answers, ...one }) => ({
        ...one,
        answers: answers.map(({ says }) => says),
      })),
      /** Why no plan can save this day, and the things to choose between. Null when it is worth looking for one. */
      choice: day.friend ? null : choiceIn(day),
      /** Whether the messages of a plan you keep leave by themselves. */
      byMail: owner && row.byMail === true,
      from: owner ? (row.from ?? null) : null,
      yours: owner ? (row.yours ?? []) : [],
      letters: await Promise.all(
        letters.map(
          async ({
            _id,
            to,
            asks,
            about,
            text,
            state,
            note,
            at,
            mail,
            cant,
            waits,
            shows = [],
            passed = false,
          }) => ({
            id: _id,
            to,
            asks,
            about,
            text,
            state,
            note,
            at,
            shows,
            passed,
            /** They said no to a part of it, so the rest is a yes. */
            partly: state === "no" && cant !== undefined,
            refused: state === "no" ? titlesOf(day.things, cant) : [],
            /** How far your own mail has got with it. Null: it did not go by mail. Whether anybody has read it, nobody knows. */
            mail:
              owner && !ctx.world && mail && mail !== "waiting"
                ? mail === "queued"
                  ? ("sending" as const)
                  : mail
                : null,
            /** On a sample day: until when you may answer for them. */
            waits: owner && !ctx.world && state === "sent" ? (waits ?? null) : null,
            /** The link this person answers with. Only the owner may pass it on. */
            token: owner && !ctx.world ? await tokenOf(_id) : null,
            /** The toy that asks them by video. */
            film: owner && !ctx.world && !sample ? await filmOf(ctx, _id, text) : null,
            /** How to get it to them, when this is somebody the account keeps. */
            reach: reach.get(to) ?? null,
          }),
        ),
      ),
    };

    async function tokenOf(letter: (typeof letters)[number]["_id"]) {
      return (
        (
          await ctx.db
            .query("replies")
            .withIndex("by_letter", (q) => q.eq("letter", letter))
            .unique()
        )?.token ?? null
      );
    }
  },
});

/** Somebody has the day open. Tells the screen what time it is here. Nothing a query reads is written, so no plan is woken by it. */
// elsewhere-ignore: the desk is about plans, so none of it is ever inside one
export const here = mutation({
  args: { day: v.string(), ...key },
  returns: v.number(),
  handler: async (ctx, { day: id, ...who }) => {
    const { day, owner } = await enter(ctx, id, who, "see");
    if (owner) await visited(ctx, day._id);
    return Date.now();
  },
});

/** The owner is about, on the screen or in a text. That is what keeps a day without an account. */
export async function visited(ctx: Pick<MutationCtx, "db">, day: Id<"days">) {
  const visit = await ctx.db
    .query("visits")
    .withIndex("by_day", (q) => q.eq("day", day))
    .unique();
  if (visit && visit.at < Date.now() - VISIT_MS) await ctx.db.patch("visits", visit._id, { at: Date.now() });
}

// elsewhere-ignore: who may look gets decided in reality, for every plan too
export const share = mutation({
  args: { day: v.id("days"), ...key, on: v.optional(v.boolean()) },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { day: id, on = true, ...who }) => {
    const { day } = await enter(ctx, id, who, "change");
    const link = on ? (day.share ?? newToken()) : null;
    if (link !== day.share) await ctx.db.patch("days", day._id, { share: link });
    return link;
  },
});

/** Who the messages are from. The people who get one see it on their page. */
// elsewhere-ignore: who somebody is gets decided in reality, for every plan too
export const sign = mutation({
  args: { day: v.id("days"), ...key, name: v.string() },
  returns: v.null(),
  handler: async (ctx, { day: id, name, ...who }) => {
    const { day } = await enter(ctx, id, who, "change");
    const from = name.trim();
    if (from.length > NAME_CHARS) refuse("That name is too long.");
    if (from !== (day.from ?? "")) await ctx.db.patch("days", day._id, { from: from || undefined });
    return null;
  },
});

/** The day can't be saved with this in it, and you have decided that you will miss it. */
// elsewhere-ignore: the plans of the day are closed first
export const giveUp = mutation({
  args: { day: v.id("days"), ...key, thing: v.string() },
  returns: v.null(),
  handler: async (ctx, { day: id, thing, ...who }) => {
    const { day: row } = await enter(ctx, id, who, "change");
    const ask = await openAsk(ctx, row._id);
    if (ask) await stopAsk(ctx, ask);
    const before = await load(ctx, row);
    if (!before.things.some((one) => one.key === thing && one.state === "on"))
      refuse("That is not on your day.");
    await save(ctx, row, before, leaveOut(before, [thing]));
    await decided(ctx, row._id, thing);
    return null;
  },
});

/** Nobody can move it, and you go all the same: as soon as you can be there. */
// elsewhere-ignore: the plans of the day are closed first
export const goLate = mutation({
  args: { day: v.id("days"), ...key, thing: v.string() },
  returns: v.null(),
  handler: async (ctx, { day: id, thing, ...who }) => {
    const { day: row } = await enter(ctx, id, who, "change");
    const before = await load(ctx, row);
    const after = arriveLate(before, thing) ?? refuse("It would be over before you get there.");
    const ask = await openAsk(ctx, row._id);
    if (ask) await stopAsk(ctx, ask);
    await save(ctx, row, before, after);
    await decided(ctx, row._id, thing);
    return null;
  },
});

/** Somebody they only meet today can take this, about a child. They say so themselves, and then every plan may ask them. */
// elsewhere-ignore: the plans of the day are closed first
export const letHelp = mutation({
  args: { day: v.id("days"), ...key, thing: v.string(), who: v.string() },
  returns: v.null(),
  handler: async (ctx, { day: id, thing, who: helper, ...who }) => {
    const { day: row } = await enter(ctx, id, who, "change");
    const before = await load(ctx, row);
    if (!needsTrust(before, thing, helper)) refuse("They can't do that today.");
    const ask = await openAsk(ctx, row._id);
    if (ask) await stopAsk(ctx, ask);
    await save(ctx, row, before, trusting(before, helper));
    return null;
  },
});

/** They know somebody who can help, so every plan may ask them. */
// elsewhere-ignore: the plans of the day are closed first
export const bringFriend = mutation({
  args: { day: v.id("days"), ...key },
  returns: v.null(),
  handler: async (ctx, { day: id, ...who }) => {
    const { day: row } = await enter(ctx, id, who, "change");
    const before = await load(ctx, row);
    const ask = await openAsk(ctx, row._id);
    if (ask) await stopAsk(ctx, ask);
    await save(ctx, row, before, withFriend(before));
    return null;
  },
});

/** Something they asked of every plan does not count any more. */
// elsewhere-ignore: the plans of the day are closed first
export const takeBack = mutation({
  args: { day: v.id("days"), ...key, wish: v.string() },
  returns: v.null(),
  handler: async (ctx, { day: id, wish, ...who }) => {
    const { day: row } = await enter(ctx, id, who, "change");
    const before = await load(ctx, row),
      after = withoutWish(before, wish);
    // Two taps on one chip.
    if (after === before) return null;
    const ask = await openAsk(ctx, row._id);
    if (ask) await stopAsk(ctx, ask);
    await save(ctx, row, before, after);
    return null;
  },
});

/** You have told somebody who is not in the day, or not yet after all. */
// elsewhere-ignore: only what is real can be told
export const told = mutation({
  args: { day: v.id("days"), ...key, who: v.string(), thing: v.string(), done: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { day: id, who, thing, done, ...given }) => {
    const { day } = await enter(ctx, id, given, "change");
    await ctx.db.patch("days", day._id, {
      yours: (day.yours ?? []).map((one) =>
        one.who === who && one.thing === thing ? { ...one, done } : one,
      ),
    });
    return null;
  },
});

// elsewhere-ignore: what is deleted here must not live on in the memory of somebody's plan
export const forget = mutation({
  args: { day: v.id("days"), ...key },
  returns: v.null(),
  handler: async (ctx, { day: id, ...who }) => {
    const { day } = await enter(ctx, id, who, "change");
    await drop(ctx, day._id);
    return null;
  },
});
