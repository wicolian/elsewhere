// What asks, agents and the sweeper share: finding the open ask of a day, and closing it with all its plans.
import { TEMPERS } from "day-rules";
import type { Day } from "day-rules";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { worlds } from "./elsewhere";
import { ASK_LIFE_MS } from "./limits";
import { rowsOf } from "./rows";
import { PEOPLE_KEPT } from "./sizes";

export const temperOf = (agent: Pick<Doc<"agents">, "index">) => TEMPERS[agent.index]!;

/** A copy of the day for one agent to work in. */
export const openCopy = (ctx: MutationCtx, day: Id<"days">, index: number) =>
  worlds.open(ctx, { name: TEMPERS[index]!.name, meta: { day }, ttl: 2 * ASK_LIFE_MS });

export const agentsOf = (ctx: Pick<QueryCtx, "db">, ask: Id<"asks">) =>
  ctx.db
    .query("agents")
    .withIndex("by_ask", (q) => q.eq("ask", ask))
    .collect();

export const isOpen = (ask: Doc<"asks"> | null) => ask?.state === "working" || ask?.state === "ready";

/** The people of a day that its account keeps, by the name they go by. A sample and a day without an account have none. */
export async function contactsIn(ctx: Pick<QueryCtx, "db">, { _id, account }: Doc<"days">) {
  if (account === null) return [];
  const [people, contacts] = await Promise.all([
    rowsOf(ctx, "people", _id),
    ctx.db
      .query("contacts")
      .withIndex("by_account", (q) => q.eq("account", account))
      .take(PEOPLE_KEPT),
  ]);
  return people.flatMap(({ key, name, role }) => {
    const contact =
      role === "you" ? undefined : contacts.find((one) => one.name.toLowerCase() === name.toLowerCase());
    return contact ? [{ key, contact }] : [];
  });
}

const isIn = ({ state, doer, with: others }: Day["things"][number], who: string) =>
  state === "on" && (doer === who || others.includes(who));

/** Whoever said no to something today. An answer always comes to the real day, so that is where it is written down. */
export const saidNoToday = async (ctx: Pick<QueryCtx, "db">, { _id }: Doc<"days">) =>
  new Set((await rowsOf(ctx, "letters", _id)).filter(({ state }) => state === "no").map(({ to }) => to));

/**
 * The day as the rules should see it when they plan. Whoever said no to a thing on an earlier day is not free for it now,
 * and whoever said no to anything today is not asked to take over something else.
 */
export async function toPlan(ctx: Pick<QueryCtx, "db">, row: Doc<"days">, given: Day): Promise<Day> {
  const today = await saidNoToday(ctx, row);
  const day = today.size
    ? {
        ...given,
        people: given.people.map((one) => (today.has(one.key) ? { ...one, saidNo: true as const } : one)),
      }
    : given;
  const blocks = (await contactsIn(ctx, row)).flatMap(({ key, contact }) =>
    day.things
      .filter(
        (thing) =>
          contact.saidNo.includes(thing.title) &&
          !day.things.some((other) => isIn(other, key) && other.start < thing.end && thing.start < other.end),
      )
      .map(({ key: thing, start, end }) => ({
        key: `before-${key}-${thing}`,
        who: key,
        from: start,
        until: end,
        where: null,
        why: "They said no to this before.",
      })),
  );
  return blocks.length ? { ...day, blocks: [...day.blocks, ...blocks] } : day;
}

/** The plans a day is waiting for or choosing from right now. */
export async function openAsk(ctx: Pick<QueryCtx, "db">, day: Id<"days">): Promise<Doc<"asks"> | null> {
  const last = await ctx.db
    .query("asks")
    .withIndex("by_day", (q) => q.eq("day", day))
    .order("desc")
    .first();
  return isOpen(last) ? last : null;
}

/** The last words about a day. As long as they have their `text` they are being read, and the day is not yet as they say. */
export const readingOf = (ctx: Pick<QueryCtx, "db">, day: Id<"days">) =>
  ctx.db
    .query("readings")
    .withIndex("by_day", (q) => q.eq("day", day))
    .first();

/** The real day has just changed. The plans that are open have to know. */
export async function tellPlans(ctx: Pick<MutationCtx, "db" | "scheduler">, day: Id<"days">) {
  const ask = await openAsk(ctx, day);
  if (ask)
    for (const { _id } of await agentsOf(ctx, ask._id))
      await ctx.scheduler.runAfter(0, internal.crew.catchUp, { agent: _id });
}

/** Throw every plan of this ask away, except one that has just been merged. */
export async function closeAsk(ctx: MutationCtx, ask: Doc<"asks">, kept: string | null) {
  for (const { world } of await agentsOf(ctx, ask._id)) if (world !== kept) await worlds.discard(ctx, world);
  await ctx.db.patch("asks", ask._id, { state: kept ? "kept" : "stopped", kept });
}
export const stopAsk = (ctx: MutationCtx, ask: Doc<"asks">) => closeAsk(ctx, ask, null);
