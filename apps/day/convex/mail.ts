// A letter that leaves by itself, through the owner's own Gmail. Each goes out once at most. When we cannot know whether one
// has gone, we say so, and nobody sends it a second time.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalAction, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { sendMail } from "./composio";
import { contactsIn } from "./desk";
import { dateIn } from "./letters";
import type { Ctx } from "./letters";
import { limiter } from "./limits";
import { watched } from "./report";
import { mailState } from "./schema";
import { link, linkOf, origins, serviceOf } from "./services";

/** A mail that has not come to an end by now never will. */
const PATIENCE_MS = 3 * 60_000;

/** The people of a day whose messages leave by themselves when a plan is kept. */
export async function mailed(ctx: Pick<MutationCtx, "db">, day: Doc<"days">): Promise<string[]> {
  if (!day.byMail || day.account === null || !linkOf(await serviceOf(ctx, day.account), "mail")) return [];
  return (await contactsIn(ctx, day)).flatMap(({ key, contact }) => (contact.email ? [key] : []));
}

/** Send it on its way, if there is an address to send it to. */
export async function byOwnMail(ctx: Ctx, day: Doc<"days">, { _id: letter, to }: Doc<"letters">) {
  if (!(await mailed(ctx, day)).includes(to)) return;
  await ctx.db.patch("letters", letter, { mail: "queued" });
  await ctx.scheduler.runAfter(0, internal.mail.send, { letter });
  await ctx.scheduler.runAfter(PATIENCE_MS, internal.mail.late, { letter });
}

export const send = internalAction({
  args: { letter: v.id("letters") },
  handler: (ctx, { letter }) =>
    watched("mail.send", async () => {
      const mail = await ctx.runMutation(internal.mail.claim, { letter });
      if (!mail) return;
      const answer = await sendMail(mail.link, mail);
      const isSent = answer.is === "answer" && answer.status >= 200 && answer.status < 300;
      await ctx.runMutation(internal.mail.done, {
        letter,
        mail: isSent ? "sent" : answer.is === "unknown" ? "unsure" : "failed",
      });
      if (answer.is === "lost")
        await ctx.runMutation(internal.services.lost, {
          service: mail.service,
          what: "mail",
          id: mail.link.id,
        });
    }),
});

/** Whoever gets this letter from here is the only one who ever sends it. */
// elsewhere-ignore: a mail is outside of every plan
export const claim = internalMutation({
  args: { letter: v.id("letters") },
  returns: v.union(
    v.null(),
    v.object({ service: v.id("services"), link, to: v.string(), subject: v.string(), text: v.string() }),
  ),
  handler: async (ctx, { letter: id }) => {
    const letter = await ctx.db.get("letters", id),
      day = letter && (await ctx.db.get("days", letter.day));
    if (!day || letter.mail !== "queued") return null;
    const mail = letter.state === "sent" ? await written(ctx, day, letter) : null;
    await ctx.db.patch("letters", id, {
      mail: mail ? "sending" : letter.state === "sent" ? "failed" : undefined,
    });
    return mail;
  },
});

async function written(ctx: MutationCtx, day: Doc<"days">, letter: Doc<"letters">) {
  const service = day.account === null ? null : await serviceOf(ctx, day.account),
    way = linkOf(service, "mail");
  const to = (await contactsIn(ctx, day)).find(({ key }) => key === letter.to)?.contact.email;
  const reply = await ctx.db
    .query("replies")
    .withIndex("by_letter", (q) => q.eq("letter", letter._id))
    .unique();
  if (!service || !way || !to || !reply) return null;
  for (const [name, key] of [
    ["mailPerAccount", day.account!],
    ["mailPerDay", undefined],
  ] as const)
    if (!(await limiter.limit(ctx, name, key === undefined ? {} : { key })).ok) return null;
  return {
    service: service._id,
    link: way,
    to,
    subject: `${letter.asks ? "A question about" : "A change on"} ${dateIn(day.midnight)}`,
    text: `${letter.text}\n\n${letter.asks ? "Say yes or no here" : "See it here"}: ${origins()[0]}/r/${reply.token}\n`,
  };
}

// elsewhere-ignore: a mail is outside of every plan
export const done = internalMutation({
  args: { letter: v.id("letters"), mail: mailState },
  handler: async (ctx, { letter, mail }) => {
    if (await ctx.db.get("letters", letter)) await ctx.db.patch("letters", letter, { mail });
  },
});

/** Nobody came back to say how it went. One that was never touched did not go. One that was may have arrived. */
// elsewhere-ignore: a mail is outside of every plan
export const late = internalMutation({
  args: { letter: v.id("letters") },
  handler: async (ctx, { letter: id }) => {
    const mail = (await ctx.db.get("letters", id))?.mail;
    if (mail === "queued" || mail === "sending")
      await ctx.db.patch("letters", id, { mail: mail === "queued" ? "failed" : "unsure" });
  },
});
