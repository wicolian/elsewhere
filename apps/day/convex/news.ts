// What a phone hears without having asked: what became of its words, the days it can choose from, what somebody answered,
// and the messages to pass on. All of it follows from what happens to the day, wherever it happens. Somebody can text the
// trouble, keep a plan on the page, and still hear in the chat that Jo said yes.
import { problems } from "day-rules";
import { ConvexError, v } from "convex/values";
import { asPhone } from "./access";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { startAsk } from "./ask";
import { temperOf } from "./crew";
import { agentsOf, openAsk } from "./desk";
import { inside } from "./letters";
import { mailed } from "./mail";
import { phoneOf } from "./phones";
import { page, photon, say } from "./photon";
import { load, rowsOf } from "./rows";
import { broken, offer as offerText } from "./telling";
import type { Offered } from "./telling";

type Linked = Doc<"phones"> & { space: string };
const args = { phone: v.id("phones") };

const linked = async (ctx: Pick<QueryCtx, "db">, id: Id<"phones">) => {
  const phone = await ctx.db.get("phones", id);
  return phone?.state === "linked" && phone.space ? (phone as Linked) : null;
};

/** The sentence somebody can read, when a thing was refused. Anything else is a mistake of ours. */
export function sentenceOf(error: unknown): string {
  if (error instanceof ConvexError && typeof error.data === "string") return error.data;
  throw error;
}

/** The day as this phone may open it: to look, and not to touch. */
export const lookAt = ({ day, look }: Doc<"phones">) => page(`/day/${day}?share=${look}`);

/** How long the plans of a day take to notice that it has changed. */
const NOTICE_MS = 2_000;

/** Have eight days made and promise them to this phone. `lead` says why, when it had others before. */
export async function promise(ctx: MutationCtx, phone: Doc<"phones">, lead: string | null): Promise<null> {
  // Plans that are open on the page are mended where they are. Nobody wants them swept away while looking at them.
  const open = await openAsk(ctx, phone.day);
  const ask = open?._id ?? (await startAsk(ctx, phone.day, asPhone(phone)));
  await ctx.db.patch("phones", phone._id, { waits: ask, lead, offer: null });
  if (open) await ctx.scheduler.runAfter(NOTICE_MS, internal.news.offer, { phone: phone._id });
  const thinking = (await agentsOf(ctx, ask)).some(({ mode, state }) => mode === "ai" && state === "working");
  if (thinking) await say(ctx, phone.space!, "I am on it. Eight days take about a minute.");
  else await photon.setSpaceTyping(ctx, { spaceId: phone.space! });
  return null;
}

/** The words have been read, and the day is as they say. */
// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const read = internalMutation({
  args,
  returns: v.null(),
  handler: async (ctx, { phone: id }): Promise<null> => {
    const phone = await linked(ctx, id);
    const row = phone && (await ctx.db.get("days", phone.day));
    if (!row || phone.waits !== "reading") return null;
    const reading = await ctx.db
      .query("readings")
      .withIndex("by_day", (q) => q.eq("day", row._id))
      .first();
    if (reading?.text) return null; // There is more to read already, and news of that will come.
    const unsure = reading?.unsure ?? [];
    const day = await load(ctx, row);
    if (!problems(day).length) {
      await ctx.db.patch("phones", id, { waits: null });
      await say(ctx, phone.space, unsure.join(" ") || "Noted. Your day still works.");
      return null;
    }
    if (unsure.length) await say(ctx, phone.space, unsure.join(" "));
    // It refuses before it writes anything, so there is nothing to take back.
    await promise(ctx, phone, null).catch(async (error: unknown) => {
      await ctx.db.patch("phones", id, { waits: null });
      await say(ctx, phone.space, `${broken(day)} ${sentenceOf(error)}`);
    });
    return null;
  },
});

export const plansOf = async (ctx: Pick<QueryCtx, "db">, ask: Id<"asks">) =>
  (await agentsOf(ctx, ask))
    .filter(
      ({ rank, state, outcome }) => rank !== null && state === "done" && outcome && !outcome.problems.length,
    )
    .sort((a, b) => a.rank! - b.rank!);

/** The eight are ready. */
// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const offer = internalMutation({
  args,
  returns: v.null(),
  handler: async (ctx, { phone: id }): Promise<null> => {
    const phone = await linked(ctx, id);
    if (!phone || phone.waits === null || phone.waits === "reading") return null;
    const ask = await ctx.db.get("asks", phone.waits);
    if (ask?.state !== "ready") return null; // Whoever finishes it wakes this phone.
    const plans = await plansOf(ctx, ask._id);
    const told = {
      ask: ask._id,
      at: Date.now(),
      plans: plans.map(({ world, outcome }) => ({ world, shape: outcome!.shape })),
    };
    await ctx.db.patch("phones", id, { waits: null, lead: null, offer: plans.length ? told : null });
    const day = await load(ctx, (await ctx.db.get("days", phone.day))!);
    const text = plans.length
      ? offerText(day, phone.lead, plans.map(toOffer), lookAt(phone))
      : `${phone.lead ?? broken(day)} I found no day that works. Have a look yourself: ${lookAt(phone)}`;
    await say(ctx, phone.space, text);
    return null;
  },
});

export const toOffer = ({ index, outcome }: Doc<"agents">): Offered => ({
  name: temperOf({ index }).name,
  changes: outcome!.changes,
});

/** Somebody has answered on their link. */
// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const answered = internalMutation({
  args: { letter: v.id("letters") },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const letter = await ctx.db.get("letters", args.letter);
    const phone = letter && (await phoneOf(ctx, letter.day));
    const row = phone && (await ctx.db.get("days", letter.day));
    if (!row || !phone.space) return null;
    const day = await load(ctx, row);
    const name = day.people.find(({ key }) => key === letter.to)?.name ?? "Somebody";
    const note = letter.note ? ` "${letter.note}"` : "";
    if (letter.state !== "no") {
      await say(ctx, phone.space, letter.asks ? `${name} said yes.${note}` : `${name} has seen it.${note}`);
      return null;
    }
    if (!problems(day).length) {
      await say(ctx, phone.space, `${name} can't.${note} Your day still works.`);
      return null;
    }
    const lead = `${name} can't.${note} That breaks it again.`;
    await promise(ctx, phone, lead).catch((error: unknown) =>
      say(ctx, phone.space!, `${lead} ${sentenceOf(error)}`),
    );
    return null;
  },
});

/** A letter goes out in a step of its own, right after a day is kept. */
const TRIES = 10,
  AGAIN_MS = 500;

/** One message, exactly as the other person should get it. Nothing of ours is added, because it is forwarded as it is. */
// elsewhere-ignore: a phone is no part of a day, so no plan has to remember it
export const forward = internalMutation({
  args: { ...args, letter: v.id("letters"), tries: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { phone: id, letter: about, tries = 0 }): Promise<null> => {
    const phone = await linked(ctx, id);
    const letter = await ctx.db.get("letters", about);
    if (!phone || !letter) return null;
    const reply = await ctx.db
      .query("replies")
      .withIndex("by_letter", (q) => q.eq("letter", about))
      .unique();
    if (reply)
      await say(
        ctx,
        phone.space,
        letter.asks ? `${letter.text}\n\n${page(`/r/${reply.token}`)}` : letter.text,
      );
    else if (tries < TRIES)
      await ctx.scheduler.runAfter(AGAIN_MS, internal.news.forward, {
        phone: id,
        letter: about,
        tries: tries + 1,
      });
    return null;
  },
});

/** Seconds between two messages to pass on, so that they arrive in the order they were announced. */
const APART_MS = 1_200;

/** A day has just been kept from this phone. Whoever is not told by mail gets a message to pass on, one text each. */
export async function passOn(
  ctx: MutationCtx,
  phone: Doc<"phones">,
): Promise<{ mail: string[]; pass: string[] }> {
  const day = (await ctx.db.get("days", phone.day))!;
  const [people, all, byMail] = await Promise.all([
    rowsOf(ctx, "people", day._id),
    rowsOf(ctx, "letters", day._id),
    mailed(ctx, day),
  ]);
  const held = all.filter(({ state }) => state === "held");
  const letters = held.filter(({ to }) => !byMail.includes(to));
  const names = (some: typeof held) =>
    some.map(({ to }) => inside(people.find(({ key }) => key === to)?.name ?? to));
  for (const [i, { _id }] of letters.entries())
    await ctx.scheduler.runAfter((i + 1) * APART_MS, internal.news.forward, {
      phone: phone._id,
      letter: _id,
    });
  return { mail: names(held.filter((letter) => !letters.includes(letter))), pass: names(letters) };
}
