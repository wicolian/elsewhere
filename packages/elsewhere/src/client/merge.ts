import type { FunctionHandle } from "convex/server";
import { ElsewhereError } from "../errors.js";
import { findWorld, parentOf, type AnyCtx } from "./session.js";
import { weigh, type OwnRow } from "./three-way.js";
import type { Env, Timeline } from "./timeline.js";
import type { Clash, MergeResult, Settle, WorldInfo } from "./types.js";
import { fieldsOf, rewrite, same, type Fields } from "./values.js";

async function weighAll(ctx: AnyCtx, env: Env, world: WorldInfo, target: Timeline, settle: Settle) {
  const rows = (await ctx.runQuery(env.component.rows.own, { world: world.id })) as OwnRow[];
  const weighed = await Promise.all(
    rows.map(async (row) => ({
      ...row,
      ...weigh(row, row.base && (await target.get(row.table, row.id)), settle),
    })),
  );
  return {
    steps: weighed.filter((one) => one.step !== null),
    clashes: weighed.flatMap((one) => one.clashes),
  };
}

export async function preview(ctx: AnyCtx, env: Env, id: string): Promise<{ clashes: Clash[] }> {
  const world = await findWorld(ctx, env, id);
  const { clashes } = await weighAll(ctx, env, world, parentOf(ctx, env, world), {});
  return { clashes };
}

export async function merge(ctx: AnyCtx, env: Env, id: string, settle: Settle): Promise<MergeResult> {
  const { component } = env;
  const world = await findWorld(ctx, env, id);
  if (world.kind === "dream") {
    throw new ElsewhereError(
      "DREAMS_DO_NOT_MERGE",
      `"${world.name}" is a dream. Do the same in a decision world and merge that.`,
    );
  }
  const target = parentOf(ctx, env, world);
  const { steps, clashes } = await weighAll(ctx, env, world, target, settle);
  if (clashes.length > 0) return { ok: false, clashes };

  const counts = { added: 0, changed: 0, removed: 0 };
  const ids = new Map<string, string>();
  const rename = (from: string, to: string) => void (from !== to && ids.set(from, to));

  // New rows first, oldest first, because everything else may point at them. Most only point at older ones.
  const adds = steps.flatMap(({ table, step }) => (step?.op === "add" ? [{ table, row: step.row }] : []));
  adds.sort((a, b) => a.row._creationTime - b.row._creationTime);
  const added = [];
  for (const { table, row } of adds) {
    const now = rewrite(row, ids);
    const newId = await target.adopt(table, now);
    rename(row._id, newId);
    added.push({ table, row: now, id: newId });
    counts.added++;
  }

  const sent = world.parent
    ? await ctx.runMutation(component.held.move, { from: id, to: world.parent })
    : await send(ctx, env, id, ids, rename);

  // Now every new id is known. Fix the rows that pointed at something younger than themselves.
  for (const { table, row, id } of added) {
    const patch: Fields = {};
    for (const [field, value] of Object.entries(fieldsOf(row))) {
      const fixed = rewrite(value, ids);
      if (!same(value, fixed)) patch[field] = fixed;
    }
    if (Object.keys(patch).length > 0) await target.patch(table, id, patch);
  }
  for (const { table, id, step } of steps) {
    if (step?.op === "change") {
      await target.patch(table, id, rewrite(step.patch, ids));
      counts.changed++;
    } else if (step?.op === "remove") {
      await target.remove(table, id);
      counts.removed++;
    }
  }
  await target.flush();
  await ctx.runMutation(component.worlds.close, { id, state: "merged" });
  return { ok: true, ...counts, sent, ids: Object.fromEntries(ids) };
}

/** Let out everything the world held. Scheduling is part of this transaction, so it happens exactly once or never. */
async function send(
  ctx: AnyCtx,
  { component }: Env,
  world: string,
  ids: ReadonlyMap<string, string>,
  rename: (from: string, to: string) => void,
) {
  const held = await ctx.runQuery(component.held.list, { world });
  for (const { run, payload, at, ticket } of held) {
    if (run === null) await ctx.scheduler.cancel(ticket as never);
    else {
      const when = ticket ? Math.max(at, Date.now()) : Date.now();
      const job = await ctx.scheduler.runAt(when, run as FunctionHandle<"action">, rewrite(payload, ids));
      if (ticket) rename(ticket, job);
    }
  }
  return held.length;
}
