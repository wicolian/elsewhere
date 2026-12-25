// The one door. Whoever wants to see or change a day comes through `enter`, and nothing else compares tokens.
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalQuery } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { worlds } from "./elsewhere";

export type Ctx = Pick<QueryCtx, "db" | "runQuery" | "auth"> & { world?: { id: string } | null };

/** What a caller can show: the token this browser keeps, or the token in a link the owner made. */
export type Key = { visitor?: string | undefined; share?: string | undefined };
export const key = { visitor: v.optional(v.string()), share: v.optional(v.string()) };

/** An agent at work for the owner. A symbol cannot come in over the wire, so no caller can claim to be one. */
export const CREW = Symbol("an agent at work for the owner");

const PHONE = Symbol("a linked phone");
/** A phone that has shown its code. It is the owner of the one day it is linked to, and a stranger to all others. */
export type Phone = { [PHONE]: Id<"days"> };
export const asPhone = ({ state, day }: Doc<"phones">): Phone =>
  state === "linked" ? { [PHONE]: day } : refuse(GONE);

export type Who = Key | Phone | typeof CREW;

/** Stop with a sentence the screen can show as it is. */
export function refuse(sentence: string): never {
  throw new ConvexError(sentence);
}

export const GONE = "There is no day here. The link is old, or the day belongs to somebody else.";

/** The account that is signed in, or null. */
export const accountOf = async (ctx: Pick<QueryCtx, "auth">): Promise<string | null> =>
  (await ctx.auth.getUserIdentity())?.tokenIdentifier ?? null;

export type Entered = { day: Doc<"days">; owner: boolean };

/** The day, if this caller may see or change it. In a copy, the row is the copy's and the rights are those of now. */
export async function enter(ctx: Ctx, given: string, who: Who, to: "see" | "change"): Promise<Entered> {
  // It may come out of an address somebody typed.
  const id = ctx.db.normalizeId("days", given) ?? refuse(GONE);
  const day = await ctx.db.get("days", id);
  if (who === CREW) return { day: day ?? refuse(GONE), owner: true };
  if (PHONE in who) return { day: day && who[PHONE] === id ? day : refuse(GONE), owner: true };
  const real = ctx.world ? await ctx.runQuery(internal.access.asItIs, { day: id, world: ctx.world.id }) : day;
  // A private day and a day that never was get the same answer.
  if (!day || !real) refuse(GONE);
  const owner =
    real.account === null
      ? !!who.visitor && who.visitor === real.visitor
      : (await accountOf(ctx)) === real.account;
  const guest =
    real.sample !== null ||
    (real.share !== null && who.share === real.share) ||
    (!owner && !!who.share && (await ctx.runQuery(internal.access.texted, { day: id, look: who.share })));
  if (!owner && !guest) refuse(GONE);
  if (!owner && to === "change") refuse("Only the person whose day this is can change it.");
  return { day, owner };
}

/** The day, if the account that is signed in keeps it, and null for everybody else. For screens that may be there before the day is. */
export async function dayOfAccount(
  ctx: Pick<QueryCtx, "db" | "auth">,
  given: string,
): Promise<Doc<"days"> | null> {
  const id = ctx.db.normalizeId("days", given),
    account = await accountOf(ctx);
  const day = id && account !== null ? await ctx.db.get("days", id) : null;
  return day?.account === account ? day : null;
}

/** The real row, asked for from inside a copy. A copy only ever answers for the day it is a copy of. */
export const asItIs = internalQuery({
  args: { day: v.id("days"), world: v.string() },
  handler: async (ctx, { day, world }): Promise<Doc<"days"> | null> => {
    const copy = await worlds.get(ctx, world);
    return (copy?.meta as { day?: string } | null)?.day === day ? await ctx.db.get("days", day) : null;
  },
});

/** Whether this token came in a text to the phone of this day. It is worth nothing once the phone is unlinked. */
export const texted = internalQuery({
  args: { day: v.id("days"), look: v.string() },
  handler: async (ctx, { day, look }): Promise<boolean> =>
    (
      await ctx.db
        .query("phones")
        .withIndex("by_day", (q) => q.eq("day", day))
        .collect()
    ).some((phone) => phone.state === "linked" && phone.look === look),
});

/** A token has to be long enough that nobody guesses it. */
export function checkVisitor(visitor: string) {
  if (visitor.length < 16 || visitor.length > 64) refuse("That visitor token is not valid.");
}

/** For what only makes sense for real: answering a letter, signing in. */
export function onlyForReal(ctx: { world: object | null }) {
  if (ctx.world) refuse("That only works on the real day, not on a plan.");
}

/** A link nobody can guess. */
export const newToken = () => crypto.randomUUID().replaceAll("-", "");
