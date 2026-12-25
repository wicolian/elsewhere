// What signing in gives you: your days stay, on every device, and so do your people.
import { v } from "convex/values";
import { accountOf, checkVisitor, refuse } from "./access";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { temperOf } from "./desk";
import { NOTE_CHARS, PEOPLE_KEPT, TITLE_CHARS } from "./sizes";
import { rowsOf } from "./rows";
import { role } from "./schema";

const signedIn = async (ctx: Pick<QueryCtx, "auth">) => (await accountOf(ctx)) ?? refuse("Sign in first.");

export const me = query({
  args: {},
  returns: v.union(
    v.object({ name: v.union(v.string(), v.null()), email: v.union(v.string(), v.null()) }),
    v.null(),
  ),
  handler: async (ctx) => {
    const who = await ctx.auth.getUserIdentity();
    return who && { name: who.name ?? null, email: who.email ?? null };
  },
});

/** The days this browser made belong to the account from now on, and the browser's token opens them no more. */
// elsewhere-ignore: whose day it is gets decided in reality, for every plan too
export const claim = mutation({
  args: { visitor: v.string() },
  returns: v.number(),
  handler: async (ctx, { visitor }) => {
    const account = await signedIn(ctx);
    checkVisitor(visitor);
    // A day that has an account has no visitor, so nobody can claim it a second time.
    const days = await ctx.db
      .query("days")
      .withIndex("by_visitor", (q) => q.eq("visitor", visitor))
      .take(200);
    const own = days.filter(({ sample }) => sample === null);
    for (const { _id } of own) {
      await ctx.db.patch("days", _id, { account, visitor: null });
      // It is kept until its owner deletes it, so nobody has to count the visits.
      const visit = await ctx.db
        .query("visits")
        .withIndex("by_day", (q) => q.eq("day", _id))
        .unique();
      if (visit) await ctx.db.delete("visits", visit._id);
    }
    return own.length;
  },
});

export const days = query({
  args: {},
  handler: async (ctx) => {
    const account = await signedIn(ctx);
    const mine = await ctx.db
      .query("days")
      .withIndex("by_account", (q) => q.eq("account", account))
      .order("desc")
      .take(50);
    return await Promise.all(
      mine.map(async (day) => ({ day: day._id, midnight: day.midnight, says: await story(ctx, day) })),
    );
  },
});

/** What happened to a day, in one line. */
async function story(ctx: QueryCtx, day: Doc<"days">): Promise<string> {
  if (!day.wrong) {
    const count = (await rowsOf(ctx, "things", day._id)).length;
    return count
      ? `${count} ${count === 1 ? "thing" : "things"}, and nothing went wrong.`
      : "Nothing in it yet.";
  }
  const ask = await ctx.db
    .query("asks")
    .withIndex("by_day", (q) => q.eq("day", day._id))
    .order("desc")
    .first();
  const kept = ask?.kept
    ? await ctx.db
        .query("agents")
        .withIndex("by_world", (q) => q.eq("world", ask.kept!))
        .unique()
    : null;
  return `${day.wrong} ${kept ? `You kept the plan of ${temperOf(kept).name}.` : "You have not kept a plan yet."}`;
}

const maybe = v.optional(v.string());
export const people = query({
  args: {},
  handler: async (ctx) =>
    (await contactsOf(ctx, await signedIn(ctx))).map(({ _id, name, role, phone, email, saidNo }) => ({
      id: _id,
      name,
      role,
      phone,
      email,
      saidNo,
    })),
});
const contactsOf = (ctx: Pick<QueryCtx, "db">, account: string) =>
  ctx.db
    .query("contacts")
    .withIndex("by_account", (q) => q.eq("account", account))
    .take(PEOPLE_KEPT);

// elsewhere-ignore: the people somebody keeps are no part of a day
export const savePerson = mutation({
  args: { id: v.optional(v.id("contacts")), name: v.string(), role, phone: maybe, email: maybe },
  returns: v.id("contacts"),
  handler: async (ctx, { id, ...given }) => {
    const account = await signedIn(ctx);
    const person = {
      name: given.name.trim(),
      role: given.role,
      phone: given.phone?.trim() || null,
      email: given.email?.trim() || null,
    };
    if (!person.name) refuse("Give them a name.");
    if (person.name.length > TITLE_CHARS) refuse("That name is too long.");
    if (person.phone && !/^[+()\d\s-]{4,30}$/.test(person.phone))
      refuse("That does not look like a phone number.");
    if (
      person.email &&
      (person.email.length > NOTE_CHARS || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email))
    )
      refuse("That does not look like an email address.");
    if (id) {
      await mine(ctx, account, id);
      await ctx.db.patch("contacts", id, person);
      return id;
    }
    if ((await contactsOf(ctx, account)).length >= PEOPLE_KEPT)
      refuse(`${PEOPLE_KEPT} people is the most we keep. Forget somebody first.`);
    return await ctx.db.insert("contacts", { account, ...person, saidNo: [] });
  },
});

// elsewhere-ignore: the people somebody keeps are no part of a day
export const forgetPerson = mutation({
  args: { id: v.id("contacts") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await mine(ctx, await signedIn(ctx), id);
    await ctx.db.delete("contacts", id);
    return null;
  },
});

async function mine(ctx: Pick<QueryCtx, "db">, account: string, id: Doc<"contacts">["_id"]) {
  if ((await ctx.db.get("contacts", id))?.account !== account) refuse("That person is not on your list.");
}

/** Deletes everything we keep for this account: every day with all that belongs to it, and every person. */
// elsewhere-ignore: what is deleted here must not live on in the memory of somebody's plan
export const remove = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await ctx.scheduler.runAfter(0, internal.sweep.close, {
      account: await signedIn(ctx),
      before: Date.now(),
    });
    return null;
  },
});
