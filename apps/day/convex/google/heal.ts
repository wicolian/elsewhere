// The day heals before you notice. When the calendar breaks a day that follows it, the eight start by themselves, and in the
// evening they rehearse tomorrow. The fixes wait on the screen: nothing is kept, sent or written until somebody chooses.
// elsewhere-ignore-file: this starts the plans, so none of it is ever inside one
import { choiceIn, needsPlan, problems } from "day-rules";
import { ConvexError, v } from "convex/values";
import { accountOf, CREW } from "../access";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, query } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { startAsk } from "../ask";
import { openAsk, readingOf } from "../desk";
import { ASK_LIFE_MS, limiter } from "../limits";
import { plansOf } from "../phone/news";
import { load } from "../rows";
import { isFollowing, syncOf } from "./following";
import type { LocalDay } from "./zones";

const MINUTE = 60_000,
  DAY = 24 * 60 * MINUTE;
/** From this minute of the evening on, tomorrow counts. Before that it is still being made. */
const EVENING = 18 * 60;

type Followed = Doc<"syncs">["days"][number];
/** Somebody has just looked at their calendar for them. `changed` are the days that are different now. */
export async function rehearse(
  ctx: MutationCtx,
  sync: Pick<Doc<"syncs">, "_id" | "rehearsed" | "days">,
  [today, tomorrow]: [LocalDay, LocalDay],
  changed: readonly Id<"days">[],
) {
  const start = (day: Id<"days">, isRehearsal: boolean) =>
    ctx.scheduler.runAfter(0, internal.google.heal.start, { sync: sync._id, day, isRehearsal });
  const of = ({ midnight }: LocalDay) => sync.days.find((one) => isSameDay(one, midnight));
  const now = of(today),
    next = of(tomorrow);
  if (now && changed.includes(now.day)) await start(now.day, false);
  if (Date.now() < today.at(EVENING)) return;
  if (sync.rehearsed !== tomorrow.midnight) {
    await ctx.db.patch("syncs", sync._id, { rehearsed: tomorrow.midnight });
    if (next) await start(next.day, true);
  } else if (next && changed.includes(next.day)) await start(next.day, false);
}
const isSameDay = ({ midnight }: Followed, other: number) => Math.abs(midnight - other) <= 60 * MINUTE;

/** Eight plans for a day that broke while nobody was looking. On its own, so that a no from here does not undo the sync. */
export const start = internalMutation({
  args: { sync: v.id("syncs"), day: v.id("days"), isRehearsal: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { sync: id, day: dayId, isRehearsal }) => {
    const [sync, row] = [await ctx.db.get("syncs", id), await ctx.db.get("days", dayId)];
    if (!isFollowing() || !sync?.on || row?.account !== sync.account) return null;
    if ((await openAsk(ctx, dayId)) || (await readingOf(ctx, dayId))?.text != null) return null;
    const day = await load(ctx, row),
      [first] = problems(day);
    if (!first || !needsPlan(day) || (choiceIn(day)?.things.length ?? 0) > 1) return null;
    // The rehearsal is once an evening. The rest is a few times a day, however often things move.
    if (!isRehearsal && !(await limiter.limit(ctx, "healPerAccount", { key: sync.account })).ok) return null;
    if (!(await limiter.limit(ctx, "healPerDay", {})).ok) return null;
    // They are of use until it would have happened.
    const life = Math.min(DAY, Math.max(ASK_LIFE_MS, row.midnight + first.at * MINUTE - Date.now()));
    try {
      await startAsk(ctx, dayId, CREW, { life, byRules: true });
    } catch (error) {
      // It refuses before it writes anything. The day is there, and they can ask for themselves.
      if (!(error instanceof ConvexError)) throw error;
    }
    return null;
  },
});

/** What the calendar did to today and tomorrow, and whether there is something to choose from. For the owner, on their own page. */
export const news = query({
  args: {},
  handler: async (ctx) => {
    const account = isFollowing() ? await accountOf(ctx) : null,
      sync = account === null ? null : await syncOf(ctx, account);
    if (!sync?.on) return [];
    const now = Date.now();
    const near = sync.days
      .filter(
        (one) =>
          now < one.midnight + DAY &&
          (one.midnight <= now || (!!sync.rehearsed && isSameDay(one, sync.rehearsed))),
      )
      .sort((a, b) => a.midnight - b.midnight);
    const all = await Promise.all(
      near.map(async ({ day: id }) => {
        const row = await ctx.db.get("days", id);
        if (row?.account !== account) return [];
        const look = await load(ctx, row),
          [first] = problems(look);
        if (!first) return [];
        const ask = await openAsk(ctx, id),
          fixes = ask?.state === "ready" ? (await plansOf(ctx, ask._id)).length : 0;
        const state = ask?.state === "working" ? "working" : fixes ? "ready" : "yours";
        return [{ day: id, midnight: row.midnight, at: first.at, state, fixes, look } as const];
      }),
    );
    return all.flat();
  },
});
