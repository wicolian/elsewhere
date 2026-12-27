// Our Dad. He looks at every idea with the rules of his own weekend, and has a line for each way it can go. He knows only what
// Dad knows: when Mia has something of her own, he can't tell. No model is asked.
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { internalMutation } from "../_generated/server";
import { worlds } from "../elsewhere";
import { givenUp, isOpen, isPrivate, movedIn, pictureOf, thingsIn } from "./door";
import type { If, Thing } from "./door";
import { FIVE, meet } from "./fit";
import { judgeAll } from "./judge";
import { LINES } from "./lines";
import type { Line } from "./lines";

/** He takes hold of it, carries it over, and only then says so. */
const CARRY_MS = 900;

export async function say(ctx: MutationCtx, id: Id<"weekends">, line: Line) {
  const weekend = await ctx.db.get("weekends", id);
  if (weekend?.dad === "played")
    await ctx.db.patch("weekends", id, { said: { line, n: (weekend.said?.n ?? 0) + 1 } });
}

/** Somebody has shown him something. He answers in the same breath, so nobody waits for him. */
export async function answer(ctx: MutationCtx, one: If, weekend: Doc<"weekends">) {
  if (weekend.dad !== "played") return;
  const [real, things] = [await thingsIn(ctx, weekend._id), await thingsIn(ctx, weekend._id, one.world)];
  const thing = things.find(({ _id }) => _id === one.last);
  if (!thing) return;
  // He gave up choir for dinner, and now it is the swim that moves. That does not bring choir back.
  const rest = movedIn(real, things).flatMap(({ thing: id }) => (id === thing._id ? [] : [id])),
    given = givenUp(one, things, rest).filter((own) => !meet(own, thing));
  const { line, about } = askHim(
      real,
      things.filter((own) => !given.includes(own)),
      thing._id,
      weekend.refused,
    ),
    picture = pictureOf(movedIn(real, things));
  const isYes = line === "works";
  const others = one.yes.filter(({ who }) => who !== "dad");
  await ctx.db.patch("weekendIfs", one._id, {
    opened: true,
    last: about,
    yes: isYes ? [...others, { who: "dad" as const, picture, skip: given.length > 0 }] : others,
  });
  if (line === "choir" || line === "again") {
    await ctx.db.patch("weekends", weekend._id, { refused: weekend.refused + 1 });
    await ctx.scheduler.runAfter(LINES[line].until, internal.weekend.dad.take, { on: one._id, picture });
  }
  await say(ctx, weekend._id, line);
}

function askHim(real: Thing[], things: Thing[], last: Thing["_id"], refused: number) {
  const his = things
    .filter(({ who }) => who.includes("dad"))
    .map((one) => ({ ...one, id: one._id, isPrivate: isPrivate(one) }));
  const { line, about } = judgeAll(his, new Map(real.map(({ _id, at }) => [_id, at])), last, refused);
  return { line, about: about as Thing["_id"] };
}

/** He drags it to five himself, unless something has moved since he said so. */
// elsewhere-ignore: the thing itself is moved by `things.put`
export const take = internalMutation({
  args: { on: v.id("weekendIfs"), picture: v.string() },
  handler: async (ctx, args) => {
    const now = await asHeSawIt(ctx, args);
    if (!now) return;
    const { one, weekend } = now;
    await ctx.runMutation(internal.weekend.things.put, { thing: one.last, at: FIVE, world: one.world });
    const real = await thingsIn(ctx, weekend._id),
      things = await thingsIn(ctx, weekend._id, one.world),
      moved = movedIn(real, things);
    // It is at five for real already, so there is nothing left to say yes to.
    if (!moved.length) {
      await worlds.discard(ctx, one.world);
      await ctx.db.patch("weekendIfs", one._id, {
        ...{ state: "back", closed: { at: Date.now(), by: "dad", moved: [], skipped: [] } },
      });
      return await say(ctx, weekend._id, "back");
    }
    // Something else was moved, too, and that does not fit yet.
    const { line, about } = askHim(real, things, one.last, weekend.refused);
    if (line !== "works") {
      await ctx.db.patch("weekendIfs", one._id, { last: about });
      return await say(ctx, weekend._id, line);
    }
    const picture = pictureOf(moved);
    await ctx.db.patch("weekendIfs", one._id, {
      yes: [...one.yes.filter(({ who }) => who !== "dad"), { who: "dad", picture, skip: false }],
    });
    await ctx.scheduler.runAfter(CARRY_MS, internal.weekend.dad.tellMoved, { on: one._id, picture });
  },
});

// elsewhere-ignore: what he says is never part of a what if
export const tellMoved = internalMutation({
  args: { on: v.id("weekendIfs"), picture: v.string() },
  handler: async (ctx, args) => {
    const now = await asHeSawIt(ctx, args);
    if (now) await say(ctx, now.weekend._id, "moved");
  },
});

async function asHeSawIt(
  ctx: MutationCtx,
  { on, picture }: { on: Id<"weekendIfs">; picture: string },
): Promise<{ one: If; weekend: Doc<"weekends"> } | null> {
  const one = await ctx.db.get("weekendIfs", on);
  const weekend = one && (await ctx.db.get("weekends", one.weekend));
  if (!weekend || !isOpen(one) || weekend.dad !== "played") return null;
  // You are talking to him. He listens first.
  if (weekend.chat?.at(-1)?.by === "mia") return null;
  const things = await thingsIn(ctx, weekend._id, one.world);
  return pictureOf(movedIn(await thingsIn(ctx, weekend._id), things)) === picture ? { one, weekend } : null;
}
