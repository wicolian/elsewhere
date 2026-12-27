// What one phone sees: the weekend as it is, the what ifs that are open, and how the last one ended. This is the only query that
// tells anybody about things, and it leaves out what the others keep to themselves.
import { query } from "../_generated/server";
import type { QueryCtx } from "../_generated/server";
import { worlds } from "../elsewhere";
import { find, ifsOf, isOpen, isPrivate, movedIn, pictureOf, seat, thingsIn } from "./door";
import type { If, Seated, Thing } from "./door";
import { meet, NAMES } from "./fit";
import type { Person } from "./fit";

/** Null: there is no such weekend, or not any more. */
export const see = query({
  args: seat,
  handler: async (ctx, { seat }) => {
    const found = await find(ctx, seat);
    if (!found) return null;
    const { weekend, me } = found;
    const real = await thingsIn(ctx, weekend._id);
    const ifs = (await ifsOf(ctx, weekend._id)).filter(({ by, state, closed }) =>
      closed ? true : by === me || state === "shown",
    );
    const phones = await ctx.db
      .query("weekendSeats")
      .withIndex("by_weekend", (q) => q.eq("weekend", weekend._id))
      .take(20);
    return {
      me,
      dad: weekend.dad,
      isDadHere: weekend.dad === "person" && !!weekend.isHere,
      /** What our Dad says is his to tell. */
      said: me === "dad" && weekend.dad === "played" ? weekend.said : null,
      refused: me === "dad" ? weekend.refused : 0,
      /** Only those that are here right now. */
      phones: phones.filter(({ person, away }) => person === me && !away).length,
      now: real.filter(({ who }) => who.includes(me)).map(told),
      ifs: await Promise.all(ifs.filter(isOpen).map((one) => tellIf(ctx, found, one, real))),
      // With our own Dad an idea that was put away takes nothing from what is real: how to undo it, and how the story goes on.
      last: tellLast(
        (weekend.dad === "played" &&
          (ifs.find(({ state }) => state === "real") ?? ifs.find(({ state }) => state === "undone"))) ||
          ifs.find(({ closed }) => closed),
        real,
        me,
      ),
    };
  },
});

const told = (thing: Thing) => {
  const { _id: id, name, toy, at, minutes, off, by } = thing;
  return { id, name, toy, at, minutes, off, by, isPrivate: isPrivate(thing) };
};

async function tellIf(ctx: QueryCtx, { weekend, me }: Seated, one: If, real: Thing[]) {
  const things = await thingsIn(ctx, weekend._id, one.world);
  const moved = movedIn(real, things),
    picture = pictureOf(moved);
  const { clashes } = await worlds.preview(ctx, one.world);
  const other = one.by === me ? one.to : one.by;
  const isYes = (who: Person) => one.yes.some((yes) => yes.who === who && yes.picture === picture);
  const mySkip = one.yes.some((yes) => yes.who === me && yes.picture === picture && yes.skip);
  // Only that there is something at that hour, and only once they have the same picture in front of them. Never what it is.
  const isBusy =
    one.opened &&
    things.some(
      (thing) =>
        isPrivate(thing) &&
        thing.who[0] === other &&
        moved.some(({ thing: id }) => meet(thing, get(things, id))),
    );
  return {
    id: one._id,
    by: one.by,
    other,
    state: one.state,
    opened: one.opened,
    last: one.last,
    picture,
    moved,
    things: things
      .filter(({ who }) => who.includes(me))
      .map((thing) => {
        // What you said you would skip for this.
        const isGiven =
          isPrivate(thing) && mySkip && moved.some(({ thing: id }) => meet(thing, get(things, id)));
        return { ...told(thing), off: thing.off || isGiven };
      }),
    busy: isBusy ? NAMES[other] : null,
    yes: { me: isYes(me), other: isYes(other) },
    /** Somebody made something else real meanwhile, about the very same thing. */
    inWay: clashes.flatMap(({ id, field }) =>
      field === "at" && moved.some(({ thing }) => thing === id) ? [id as Thing["_id"]] : [],
    ),
  };
}
const get = (things: Thing[], id: Thing["_id"]) => things.find(({ _id }) => _id === id)!;

function tellLast(one: If | undefined, real: Thing[], me: Person) {
  if (!one?.closed) return null;
  const { moved, skipped, by, at } = one.closed;
  const names = new Map(real.map((thing) => [thing._id, thing]));
  return {
    id: one._id,
    by: one.by,
    state: one.state,
    endedBy: by,
    at,
    moved: moved.flatMap(({ thing, was, now }) => {
      const { name, minutes } = names.get(thing) ?? {};
      return name && minutes ? [{ thing, name, was, now }] : [];
    }),
    skipped: skipped.flatMap((id) => {
      const thing = names.get(id);
      return thing?.who.includes(me) ? [thing.name] : [];
    }),
    canUndo: one.state === "real" && moved.every(({ thing, now }) => names.get(thing)?.at === now),
  };
}

/** Whatever somebody else holds right now. Asked for alone, so a moving finger does not ask for the weekend again. */
export const hands = query({
  args: seat,
  handler: async (ctx, { seat }) => {
    const found = await find(ctx, seat);
    if (!found) return [];
    const { weekend, me } = found;
    const all = await ctx.db
      .query("weekendHands")
      .withIndex("by_weekend", (q) => q.eq("weekend", weekend._id))
      .take(3);
    const seen = [];
    for (const { by, tab, on, thing, x, y } of all) {
      const isShown = on !== null && (await ctx.db.get("weekendIfs", on))?.state === "shown";
      // Before you show it to somebody, nobody sees you try. Our own Dad looks over your shoulder.
      if (by === me || isShown || weekend.dad === "played") seen.push({ by, tab, on, thing, x, y });
    }
    return seen;
  },
});
