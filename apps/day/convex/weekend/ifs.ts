// A what if, from the first drag to the moment it is real. The copy is a world of our own component, so no thing is changed for
// anybody before both have said yes to the same picture.
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { refuse } from "../access";
import { worlds } from "../elsewhere";
import { IF_LIFE_MS } from "../limits";
import { answer, say } from "./dad";
import {
  enter,
  find,
  ifsOf,
  isOpen,
  isPrivate,
  JUST_MOVED,
  movedIn,
  pictureOf,
  seat,
  thingsIn,
} from "./door";
import type { If, Seated, Thing } from "./door";
import { FIVE, isHour, meet } from "./fit";
import type { Person } from "./fit";
import { wayFor } from "./ways";

const OVER = "This what if is over.";
/** Jo is quick, but not so quick that she talks into Dad's first answer. */
const CAKE_MS = 11_000;
/** Nobody needs to see a hand move more often than this. */
const HAND_MS = 40;

const on = v.id("weekendIfs");
const thing = v.id("weekendThings");

/** The what if, if it is open and this person knows of it. One that was not shown to them does not exist for them. */
async function openIf(ctx: MutationCtx, { weekend, me }: Seated, id: Id<"weekendIfs">): Promise<If> {
  const one = await ctx.db.get("weekendIfs", id);
  if (one?.weekend !== weekend._id || (one.by !== me && one.state === "draft")) refuse(OVER);
  return isOpen(one) ? one : refuse(OVER);
}

/** Put something at another hour, in a what if. The first move opens one. */
// elsewhere-ignore: the thing itself is moved by `things.put`
export const move = mutation({
  args: { ...seat, on: v.union(on, v.null()), thing, at: v.number() },
  returns: v.union(on, v.null()),
  handler: async (ctx, { seat, on, thing: id, at }) => {
    const seated = await enter(ctx, seat),
      { weekend, me } = seated;
    if (!isHour(at)) refuse("Drop it on one of the two days.");
    const real = await thingsIn(ctx, weekend._id);
    const thing = real.find(({ _id }) => _id === id);
    // What belongs to somebody else alone gets the same answer as what never was.
    if (!thing?.who.includes(me)) refuse("That is not in this weekend any more.");
    if (isPrivate(thing)) refuse(`${thing.name} has a fixed hour.`);
    const one = on
      ? await openIf(ctx, seated, on)
      : ((await ownIf(ctx, seated)) ?? (await begin(ctx, seated, id)));
    return await putThere(ctx, seated, one, id, at);
  },
});

async function putThere(
  ctx: MutationCtx,
  { weekend, me }: Seated,
  one: If,
  thing: Id<"weekendThings">,
  at: number,
): Promise<Id<"weekendIfs"> | null> {
  await ctx.runMutation(internal.weekend.things.put, { thing, at, world: one.world });
  await dropHand(ctx, weekend._id, me);
  const moved = movedIn(await thingsIn(ctx, weekend._id), await thingsIn(ctx, weekend._id, one.world));
  // Everything is back where it was. Whoever has seen it still wants to hear how it ends.
  if (!moved.length) {
    await takeBack(ctx, one, me);
    return null;
  }
  const isPlayed = weekend.dad === "played";
  const next: Partial<Doc<"weekendIfs">> = { last: thing, state: isPlayed ? "shown" : one.state };
  // Whoever shows an idea is for it. With our Dad the last word is yours, so you say yes at the end.
  if (one.by === me && one.state === "shown" && !isPlayed)
    next.yes = withYes(one, me, pictureOf(moved), false);
  await ctx.db.patch("weekendIfs", one._id, next);
  if (isPlayed) {
    await callJo(ctx, weekend);
    await answer(ctx, { ...one, ...next }, weekend);
  }
  return one._id;
}

/** Our planners look for an hour that works for everybody, and put it there. */
// elsewhere-ignore: the thing itself is moved by `things.put`
export const way = mutation({
  args: { ...seat, on },
  returns: v.null(),
  handler: async (ctx, { seat, on }) => {
    const seated = await enter(ctx, seat),
      one = await openIf(ctx, seated, on);
    const { _id: weekend } = seated.weekend;
    const all = await thingsIn(ctx, weekend),
      things = (await thingsIn(ctx, weekend, one.world)).map((thing) => ({ ...thing, id: thing._id }));
    // Not always what was moved last is in the way: the swim is fine, and dinner is still on the haircut.
    const isStuck = (id: string) => {
      const thing = things.find(({ _id }) => _id === id);
      return !!thing && things.some((other) => other !== thing && meet(other, thing));
    };
    const moved = movedIn(all, things).map(({ thing }) => thing);
    const id = isStuck(one.last) ? one.last : (moved.find(isStuck) ?? one.last);
    const real = all.find(({ _id }) => _id === id);
    const at = real && wayFor(things, id, real.at);
    if (typeof at !== "number") refuse("There is no free hour for that. Move something else.");
    await putThere(ctx, seated, one, id, at);
    return null;
  },
});

const withYes = (one: If, who: Person, picture: string, skip: boolean) => [
  ...one.yes.filter((yes) => yes.who !== who),
  { who, picture, skip },
];
export const ownIf = async (ctx: MutationCtx, { weekend, me }: Seated) =>
  (await ifsOf(ctx, weekend._id)).find((one) => isOpen(one) && one.by === me);

export async function begin(
  ctx: MutationCtx,
  { weekend, me }: Seated,
  thing: Id<"weekendThings">,
): Promise<If> {
  const endsAt = Date.now() + IF_LIFE_MS;
  const world = await worlds.open(ctx, {
    name: "What if",
    meta: { weekend: weekend._id },
    ttl: 2 * IF_LIFE_MS, // we close it ourselves, and say so
  });
  const id = await ctx.db.insert("weekendIfs", {
    ...{ weekend: weekend._id, by: me, to: me === "mia" ? "dad" : "mia", world, state: "draft" },
    ...{ opened: false, last: thing, yes: [], endsAt, closed: null },
  });
  await ctx.scheduler.runAt(endsAt, internal.weekend.ifs.runOut, { on: id });
  return (await ctx.db.get("weekendIfs", id))!;
}

async function callJo(ctx: MutationCtx, { _id, cake }: Doc<"weekends">) {
  if (cake !== "no") return;
  await ctx.db.patch("weekends", _id, { cake: "coming" });
  await ctx.scheduler.runAfter(CAKE_MS, internal.weekend.ifs.addCake, { weekend: _id });
}

/** The other one sees it from now on. */
// elsewhere-ignore: only the row about the what if changes
export const show = mutation({
  args: { ...seat, on, picture: v.string(), skip: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { seat, on, picture, skip }) => {
    const seated = await enter(ctx, seat),
      one = await openIf(ctx, seated, on);
    if (one.by !== seated.me) refuse(OVER);
    await checkYes(ctx, seated, one, picture, skip);
    await ctx.db.patch("weekendIfs", on, { state: "shown", yes: withYes(one, seated.me, picture, skip) });
    await callJo(ctx, seated.weekend);
    return null;
  },
});

/** It is on their screen now. */
// elsewhere-ignore: only the row about the what if changes
export const look = mutation({
  args: { ...seat, on },
  returns: v.null(),
  handler: async (ctx, { seat, on }) => {
    const seated = await enter(ctx, seat),
      one = await ctx.db.get("weekendIfs", on);
    if (one?.weekend === seated.weekend._id && one.state === "shown" && one.to === seated.me && !one.opened)
      await ctx.db.patch("weekendIfs", on, { opened: true });
    return null;
  },
});

/** A yes is to what was on the screen. If that has changed, or something of their own is in the way, they hear of it first. */
async function checkYes(ctx: MutationCtx, { weekend, me }: Seated, one: If, picture: string, skip: boolean) {
  const things = await thingsIn(ctx, weekend._id, one.world);
  const moved = movedIn(await thingsIn(ctx, weekend._id), things);
  if (pictureOf(moved) !== picture) refuse(JUST_MOVED);
  const [mine] = inWayOf(me, things, moved);
  if (mine && !skip) refuse(`You have ${mine.name.toLowerCase()} then.`);
}
const inWayOf = (who: Person, things: Thing[], moved: { thing: Id<"weekendThings"> }[]) =>
  things.filter(
    (one) =>
      isPrivate(one) &&
      one.who[0] === who &&
      things.some((other) => moved.some(({ thing }) => thing === other._id) && meet(one, other)),
  );

/** Yes to this very picture. When the other one has said yes to the same, it is real, for everybody and in one step. */
// elsewhere-ignore: the merge writes to the things, and that is the component's own
export const yes = mutation({
  args: { ...seat, on, picture: v.string(), skip: v.boolean() },
  returns: v.object({ isReal: v.boolean() }),
  handler: async (ctx, { seat, on, picture, skip }) => {
    const seated = await enter(ctx, seat),
      one = await openIf(ctx, seated, on);
    if (one.state !== "shown") refuse("Show it first.");
    await checkYes(ctx, seated, one, picture, skip);
    const all = withYes(one, seated.me, picture, skip);
    await ctx.db.patch("weekendIfs", on, { yes: all });
    if (![one.by, one.to].every((who) => all.some((yes) => yes.who === who && yes.picture === picture)))
      return { isReal: false };
    await makeReal(ctx, seated, { ...one, yes: all });
    return { isReal: true };
  },
});

async function makeReal(ctx: MutationCtx, { weekend, me }: Seated, one: If) {
  const things = await thingsIn(ctx, weekend._id, one.world),
    moved = movedIn(await thingsIn(ctx, weekend._id), things);
  const skipped = one.yes
    .filter(({ skip }) => skip)
    .flatMap(({ who }) => inWayOf(who, things, moved))
    .map(({ _id }) => _id);
  // Even what only one of them knows rides along in the copy, so all of it happens or none.
  if (skipped.length)
    await ctx.runMutation(internal.weekend.things.skip, { things: skipped, off: true, world: one.world });
  const merged = await worlds.merge(ctx, one.world, {
    // Both have said yes to this hour, knowing which one it is for real by now: that is part of the picture.
    settle: ({ field }) => (field === "at" ? "world" : undefined),
  });
  if (!merged.ok) refuse(JUST_MOVED);
  await close(ctx, one, "real", me, { moved, skipped });
  await catchUp(ctx, weekend._id);
  if (moved.some(({ thing }) => things.find(({ _id }) => _id === thing)?.toy === "food"))
    await say(ctx, weekend._id, "done");
}

const close = (
  ctx: MutationCtx,
  one: If,
  state: If["state"],
  by: Person | null,
  what: Pick<NonNullable<If["closed"]>, "moved" | "skipped"> = { moved: [], skipped: [] },
) => ctx.db.patch("weekendIfs", one._id, { state, closed: { at: Date.now(), by, ...what } });

/** Something has changed for real. Every what if that is open shows it now, with its own idea on top. */
export async function catchUp(ctx: MutationCtx, weekend: Id<"weekends">) {
  const real = await thingsIn(ctx, weekend);
  for (const one of (await ifsOf(ctx, weekend)).filter(isOpen)) {
    await worlds.refresh(ctx, one.world);
    // Somebody else's idea was the same, and it is real already.
    if (movedIn(real, await thingsIn(ctx, weekend, one.world)).length) continue;
    await worlds.discard(ctx, one.world);
    await close(ctx, one, "same", null);
  }
}

export async function takeBack(
  ctx: MutationCtx,
  one: If,
  by: Person | null,
  state: "back" | "no" | "over" = "back",
) {
  await worlds.discard(ctx, one.world);
  // Nobody has to hear of an idea that nobody saw.
  if (one.state === "draft" && state !== "over") await ctx.db.delete("weekendIfs", one._id);
  else await close(ctx, one, state, by);
  if (state === "back") await say(ctx, one.weekend, "back");
}

/** Whoever began it takes it back, and the other one says no. Either way nothing has happened. */
// elsewhere-ignore: only the row about the what if changes
export const end = mutation({
  args: { ...seat, on },
  returns: v.null(),
  handler: async (ctx, { seat, on }) => {
    const seated = await enter(ctx, seat),
      one = await openIf(ctx, seated, on);
    await dropHand(ctx, seated.weekend._id, seated.me);
    await takeBack(ctx, one, seated.me, one.by === seated.me ? "back" : "no");
    return null;
  },
});

// elsewhere-ignore: only the row about the what if changes
export const runOut = internalMutation({
  args: { on },
  handler: async (ctx, { on }) => {
    const one = await ctx.db.get("weekendIfs", on);
    if (one && isOpen(one)) await takeBack(ctx, one, null, "over");
  },
});

/** Back to how it was before it became real, for everybody and in one step. */
// elsewhere-ignore: the things are moved by `things.put`
export const undo = mutation({
  args: { ...seat, on },
  returns: v.null(),
  handler: async (ctx, { seat, on }) => {
    const { weekend, me } = await enter(ctx, seat),
      one = await ctx.db.get("weekendIfs", on);
    if (one?.weekend !== weekend._id || one.state !== "real" || !one.closed) refuse(OVER);
    const { moved, skipped } = one.closed,
      real = await thingsIn(ctx, weekend._id);
    if (moved.some(({ thing, now }) => real.find(({ _id }) => _id === thing)?.at !== now))
      refuse("It has moved again since. Show them something new.");
    for (const { thing, was } of moved)
      await ctx.runMutation(internal.weekend.things.put, { thing, at: was });
    if (skipped.length) await ctx.runMutation(internal.weekend.things.skip, { things: skipped, off: false });
    await ctx.db.patch("weekendIfs", on, {
      state: "undone",
      closed: { ...one.closed, by: me, at: Date.now() },
    });
    await catchUp(ctx, weekend._id);
    await say(ctx, weekend._id, "back");
    return null;
  },
});

/** Jo knows nothing of any what if. She adds a cake to the real weekend, and every what if has it a moment later. */
// elsewhere-ignore: the cake is added by `things.add`
export const addCake = internalMutation({
  args: { weekend: v.id("weekends") },
  handler: async (ctx, { weekend: id }) => {
    const weekend = await ctx.db.get("weekends", id);
    if (weekend?.cake !== "coming") return;
    const open = (await ifsOf(ctx, id)).filter(isOpen);
    // Nobody is looking at a what if any more. She waits for the next one.
    if (!open.length) return void (await ctx.db.patch("weekends", id, { cake: "no" }));
    const taken = [
      await thingsIn(ctx, id),
      ...(await Promise.all(open.map(({ world }) => thingsIn(ctx, id, world)))),
    ]
      .flat()
      .filter((thing) => !isPrivate(thing));
    const at = [FIVE - 180, FIVE - 240, FIVE - 60, FIVE - 1440].find(
      (at) => !taken.some((thing) => meet(thing, { at, minutes: 60 })),
    );
    await ctx.db.patch("weekends", id, { cake: "there" });
    if (at === undefined) return;
    await ctx.runMutation(internal.weekend.things.add, {
      ...{ weekend: id, name: "Cake", toy: "cafe", who: ["mia", "dad", "jo"], by: "jo", at, minutes: 60 },
    });
    await catchUp(ctx, id);
  },
});

async function handOf(ctx: MutationCtx, weekend: Id<"weekends">, by: Person) {
  const all = await ctx.db
    .query("weekendHands")
    .withIndex("by_weekend", (q) => q.eq("weekend", weekend))
    .take(3);
  return all.find((hand) => hand.by === by) ?? null;
}
async function dropHand(ctx: MutationCtx, weekend: Id<"weekends">, by: Person) {
  const hand = await handOf(ctx, weekend, by);
  if (hand) await ctx.db.delete("weekendHands", hand._id);
}

/** Where a finger is right now, so that the other screens move with it. Null lets go. */
// elsewhere-ignore: a hand is never part of a what if
export const hold = mutation({
  args: {
    ...seat,
    tab: v.string(),
    on: v.union(on, v.null()),
    held: v.union(v.null(), v.object({ thing, x: v.number(), y: v.number() })),
  },
  returns: v.null(),
  handler: async (ctx, { seat, tab, on, held }) => {
    // It comes many times a second, so it finds its own way in and counts by its own row.
    const found = await find(ctx, seat);
    if (!found) return null;
    const { weekend, me } = found,
      before = await handOf(ctx, weekend._id, me),
      at = Date.now();
    if (!held) return (void (before && (await ctx.db.delete("weekendHands", before._id))), null);
    if (before && at - before.at < HAND_MS) return null;
    const thing = await ctx.db.get("weekendThings", held.thing);
    if (thing?.weekend !== weekend._id || !thing.who.includes(me) || isPrivate(thing)) return null;
    if (on && (await ctx.db.get("weekendIfs", on))?.weekend !== weekend._id) return null;
    const inside = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
    const next = { tab: tab.slice(0, 40), on, thing: held.thing, x: inside(held.x), y: inside(held.y), at };
    if (before) await ctx.db.patch("weekendHands", before._id, next);
    else await ctx.db.insert("weekendHands", { weekend: weekend._id, by: me, ...next });
    return null;
  },
});
