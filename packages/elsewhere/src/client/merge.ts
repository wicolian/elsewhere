import type { FunctionHandle, FunctionReturnType } from "convex/server";
import type { GenericId } from "convex/values";
import { ElsewhereError } from "../errors.js";
import { newIds, rewrite } from "../ids.js";
import { deleteFile, dropFiles } from "./files.js";
import { findWorld, parentOf, type AnyCtx } from "./session.js";
import { undecided, weigh, type Choose, type OwnRow } from "./three-way.js";
import type { Env, Timeline } from "./timeline.js";
import type { Clash, MergeResult, WorldInfo } from "./types.js";
import { fieldsOf, same, type Fields } from "./values.js";

type Held = FunctionReturnType<Env["component"]["held"]["list"]>[number];
const isCall = ({ answer }: Held) => answer !== undefined;

async function weighAll(ctx: AnyCtx, env: Env, world: WorldInfo, target: Timeline, choose: Choose) {
  const rows = (await ctx.runQuery(env.component.rows.own, { world: world.id })) as OwnRow[];
  // What goes out for real. Merging into another world, it goes on waiting there.
  const held = world.parent ? [] : await ctx.runQuery(env.component.held.list, { world: world.id });
  const weighed = await Promise.all(
    rows.map(async (row) => ({
      ...row,
      ...weigh(env.schema, row, row.base && (await target.get(row.table, row.id)), choose),
    })),
  );
  return {
    held,
    steps: weighed.filter((one) => one.step !== null),
    clashes: [
      ...weighed.flatMap((one) => one.clashes),
      ...(await ranAlready(ctx, held)).filter((clash) => !choose(clash)),
    ],
  };
}

/** Real jobs this world cancelled that did not wait for it. Nothing can bring those back, so somebody has to know. */
async function ranAlready(ctx: AnyCtx, held: Held[]): Promise<Clash[]> {
  const cancels = held
    .filter(({ run, kind }) => run === null && kind !== "file")
    .map(({ ticket }) => ticket!);
  const clashes = cancels.map(async (id): Promise<Clash[]> => {
    const job = await ctx.db.system.get(id as GenericId<"_scheduled_functions">);
    const state = job?.state.kind ?? "gone";
    if (state === "pending" || state === "canceled") return [];
    const table = "_scheduled_functions";
    const sides = { base: "pending", reality: state, world: "canceled" };
    return [{ key: `${table}/${id}`, table, id, field: null, ...sides, why: "already-ran" }];
  });
  return (await Promise.all(clashes)).flat();
}

export async function preview(ctx: AnyCtx, env: Env, id: string): Promise<{ clashes: Clash[] }> {
  const world = await findWorld(ctx, env, id);
  const { clashes } = await weighAll(ctx, env, world, parentOf(ctx, env, world), undecided);
  return { clashes };
}

export async function merge(ctx: AnyCtx, env: Env, id: string, choose: Choose): Promise<MergeResult> {
  const { component } = env;
  const world = await findWorld(ctx, env, id);
  if (world.kind === "dream") {
    throw new ElsewhereError(
      "DREAMS_DO_NOT_MERGE",
      `"${world.name}" is a dream. Do the same in a decision world and merge that.`,
    );
  }
  const target = parentOf(ctx, env, world);
  const { steps, held, clashes } = await weighAll(ctx, env, world, target, choose);
  if (held.some(isCall))
    clashes.push(...(await answeredDifferently(ctx, env, world)).filter((clash) => !choose(clash)));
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
    : await send(ctx, held, ids, rename);

  // Now every new id is known. Fix the rows that pointed at something younger than themselves.
  for (const { table, row, id } of added) {
    const patch: Fields = {};
    for (const [field, value] of Object.entries(fieldsOf(row))) {
      const fixed = rewrite(value, ids);
      if (!same(value, fixed)) patch[field] = fixed;
    }
    if (Object.keys(patch).length > 0) await target.patch(table, id, patch);
  }
  for (const { table, id, step, read } of steps) {
    if (step?.op === "change") {
      if (read) target.saw(id);
      await target.patch(table, id, rewrite(step.patch, ids));
      counts.changed++;
    } else if (step?.op === "remove") {
      await target.remove(table, id);
      counts.removed++;
    }
  }
  await target.flush();
  const { litter } = await ctx.runMutation(component.worlds.close, { id, state: "merged" });
  if (litter) await dropFiles(ctx, env);
  return { ok: true, ...counts, sent, ids: Object.fromEntries(ids) };
}

/** What another component answered the world, and would answer differently now. A query cannot ask it to try. */
async function answeredDifferently(ctx: AnyCtx, { component }: Env, world: WorldInfo): Promise<Clash[]> {
  const changed = await ctx.runMutation(component.calls.answeredDifferently, { world: world.id });
  return changed.map(({ id, label, was, now }) => {
    const sides = { base: was, reality: now, world: was };
    return { key: `calls/${id}`, table: "calls", id, field: null, ...sides, why: "answered-differently" };
  });
}

/** Let out everything the world held. All of it is part of this transaction, so it happens exactly once or never. */
async function send(
  ctx: AnyCtx,
  held: Held[],
  ids: ReadonlyMap<string, string>,
  rename: (from: string, to: string) => void,
) {
  for (const one of held) {
    const { run, kind, payload, at, ticket } = one;
    if (run === null && kind === "file") await deleteFile(ctx, ticket!);
    else if (run === null) await ctx.scheduler.cancel(ticket as never);
    else if (isCall(one)) {
      const answer = await ctx.runMutation(run as FunctionHandle<"mutation">, rewrite(payload, ids));
      for (const [old, made] of newIds(one.answer, answer)) rename(old, made);
    } else {
      const when = ticket ? Math.max(at, Date.now()) : Date.now();
      const job = await ctx.scheduler.runAt(when, run as FunctionHandle<"action">, rewrite(payload, ids));
      if (ticket) rename(ticket, job);
    }
  }
  return held.length;
}
