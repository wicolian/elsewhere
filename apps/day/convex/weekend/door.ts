// The door of a weekend. A phone keeps a secret, and the secret says whose side of the weekend it sees. There is no other way in.
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { refuse } from "../access";
import { atMost } from "../limits";
import { meet } from "./fit";
import type { Person } from "./fit";

export const seat = { seat: v.string() };
export const NO_WEEKEND = "This weekend is over. Start a new one.";
export const JUST_MOVED = "Something has just moved. Look again.";

type CanRead = Pick<QueryCtx, "db" | "runQuery">;
export type Seated = { weekend: Doc<"weekends">; me: Person };

export async function find(ctx: Pick<QueryCtx, "db">, secret: string): Promise<Seated | null> {
  const seat = await ctx.db
    .query("weekendSeats")
    .withIndex("by_secret", (q) => q.eq("secret", secret))
    .unique();
  const weekend = seat && (await ctx.db.get("weekends", seat.weekend));
  return weekend ? { weekend, me: seat.person } : null;
}

/** Somebody presses something. */
export async function enter(ctx: MutationCtx, secret: string): Promise<Seated> {
  const found = (await find(ctx, secret)) ?? refuse(NO_WEEKEND);
  await atMost(ctx, "changePerWeekend", found.weekend._id, "That is a lot at once.");
  return found;
}

export type Thing = Doc<"weekendThings">;
/** Everything in the weekend, for real or in a what if. It holds what others must not know, so it never leaves the server as it is. */
export const thingsIn = (ctx: CanRead, weekend: Id<"weekends">, world?: string): Promise<Thing[]> =>
  ctx.runQuery(internal.weekend.things.all, { weekend, ...(world ? { world } : {}) });

export const isPrivate = ({ who }: Pick<Thing, "who">) => who.length === 1;

export type If = Doc<"weekendIfs">;
export const isOpen = ({ state }: If) => state === "draft" || state === "shown";
export const ifsOf = (ctx: Pick<QueryCtx, "db">, weekend: Id<"weekends">) =>
  ctx.db
    .query("weekendIfs")
    .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
    .order("desc")
    .take(20);

/** What Dad has said he gives up for this idea. It stays given while the thing he gave it for stays where it is. */
export function givenUp(one: Pick<If, "yes"> | null, things: Thing[], moved: Thing["_id"][]): Thing[] {
  if (!one?.yes.some(({ who, skip }) => who === "dad" && skip)) return [];
  const forIt = things.filter(({ _id }) => moved.includes(_id));
  return things.filter(
    (thing) => isPrivate(thing) && thing.who[0] === "dad" && forIt.some((other) => meet(thing, other)),
  );
}

/** What a what if moves, and where from. Nobody can move a thing only one person knows of, so both may see all of it. */
export function movedIn(real: Thing[], things: Thing[]) {
  const was = new Map(real.map((one) => [one._id, one.at]));
  return things.flatMap(({ _id: thing, at: now }) => {
    const before = was.get(thing);
    return before === undefined || before === now ? [] : [{ thing, was: before, now }];
  });
}
/** Two pictures are the same when the same things go from the same hour to the same hour. */
export const pictureOf = (moved: ReturnType<typeof movedIn>) =>
  moved
    .map(({ thing, was, now }) => `${thing}:${was}>${now}`)
    .sort()
    .join(" ");
