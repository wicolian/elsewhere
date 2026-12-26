// Our Dad. He looks at every idea with the rules of his own weekend, and has a line for each way it can go. He knows only what
// Dad knows: when Mia has something of her own, he can't tell. No model is asked.
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { internalMutation } from "../_generated/server";
import { isOpen, isPrivate, movedIn, pictureOf, thingsIn } from "./door";
import type { If, Thing } from "./door";
import { DAY, FIVE, meet } from "./fit";
import { LINES } from "./lines";
import type { Line } from "./lines";

const NOON = 12 * 60,
  NIGHT = 21 * 60;
/** He takes hold of it, carries it over, and only then says so. */
const CARRY_MS = 900;

export async function say(ctx: MutationCtx, id: Id<"weekends">, line: Line) {
  const weekend = await ctx.db.get("weekends", id);
  if (weekend?.dad === "played")
    await ctx.db.patch("weekends", id, { said: { line, n: (weekend.said?.n ?? 0) + 1 } });
}

/** What he makes of the thing that was moved last. */
function judge(things: Thing[], thing: Thing, refused: number): Line {
  const his = things.filter(({ _id, who }) => _id !== thing._id && who.includes("dad"));
  const inWay = his.filter((other) => meet(other, thing));
  const isFiveFree = his.every((other) => !meet(other, { ...thing, at: FIVE }));
  if (inWay.some(isPrivate)) return !isFiveFree ? "clash" : refused ? "again" : "choir";
  const isDinner = thing.toy === "food",
    on = inWay.find((other) => thing.at >= other.at) ?? null;
  if (on?.toy === "park") return "football";
  if (on?.toy === "pool" && isDinner) return "swim";
  if (isDinner && thing.at % DAY < NOON) return "early";
  if (inWay.length) return "clash";
  return isDinner && thing.at % DAY >= NIGHT ? "late" : "works";
}

/** Somebody has shown him something. He answers in the same breath, so nobody waits for him. */
export async function answer(ctx: MutationCtx, one: If, weekend: Doc<"weekends">) {
  if (weekend.dad !== "played") return;
  const [real, things] = [await thingsIn(ctx, weekend._id), await thingsIn(ctx, weekend._id, one.world)];
  const thing = things.find(({ _id }) => _id === one.last);
  if (!thing) return;
  const line = judge(things, thing, weekend.refused),
    picture = pictureOf(movedIn(real, things));
  const isYes = line === "works";
  const others = one.yes.filter(({ who }) => who !== "dad");
  await ctx.db.patch("weekendIfs", one._id, {
    opened: true,
    yes: isYes ? [...others, { who: "dad" as const, picture, skip: false }] : others,
  });
  if (line === "choir" || line === "again") {
    await ctx.db.patch("weekends", weekend._id, { refused: weekend.refused + 1 });
    await ctx.scheduler.runAfter(LINES[line].until, internal.weekend.dad.take, { on: one._id, picture });
  }
  await say(ctx, weekend._id, line);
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
    const picture = pictureOf(
      movedIn(await thingsIn(ctx, weekend._id), await thingsIn(ctx, weekend._id, one.world)),
    );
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
  const things = await thingsIn(ctx, weekend._id, one.world);
  return pictureOf(movedIn(await thingsIn(ctx, weekend._id), things)) === picture ? { one, weekend } : null;
}
