import type { FunctionHandle } from "convex/server";
import type { Value } from "convex/values";
import { step, findWorld, type AnyCtx } from "./ctx.js";
import { ElsewhereError } from "../errors.js";
import { Reality, World, type Env, type Timeline } from "./timeline.js";
import type { Change, Clash, ClashKey, Diff, MergeResult, WorldInfo } from "./types.js";
import { fieldsOf, rewrite, same, type Fields, type Row } from "./values.js";

/** A row a world changed. `base` is what it was when the world opened. */
type OwnRow = { table: string; id: string; doc: Row | null; base: Row | null };
type Settle = Record<ClashKey, "reality" | "world">;

/** Every field that differs, with a missing field as undefined. */
function* differences(from: Row | null, to: Row | null): Generator<[field: string, from: Value | undefined, to: Value | undefined]> {
  const [a, b]: Fields[] = [from ? fieldsOf(from) : {}, to ? fieldsOf(to) : {}];
  for (const field of new Set([...Object.keys(a!), ...Object.keys(b!)])) {
    if (!same(a![field], b![field])) yield [field, a![field], b![field]];
  }
}

export async function diff(ctx: AnyCtx, { component }: Env, id: string): Promise<Diff> {
  const [rows, held] = await Promise.all([
    ctx.runQuery(component.rows.own, { world: id }),
    ctx.runQuery(component.held.list, { world: id }),
  ]);
  const changes: Change[] = [];
  const counts = { added: 0, changed: 0, removed: 0, held: held.length };
  for (const { table, id, doc, base } of rows as OwnRow[]) {
    const fields: Change["fields"] = {};
    for (const [field, from, to] of differences(base, doc)) fields[field] = { from: from ?? null, to: to ?? null };
    const op = !base ? "added" : !doc ? "removed" : "changed";
    if (op === "changed" && Object.keys(fields).length === 0) continue; // changed and changed back
    counts[op]++;
    changes.push({ table, id, op, fields, doc: (doc ?? base) as Value });
  }
  const effects = held.map(({ id, kind, label, payload, at }) => ({ id, kind, label, payload, at }));
  return { changes, effects, counts };
}

type Step = { op: "add"; row: Row } | { op: "change"; patch: Fields } | { op: "remove" };

/** Three-way: what the row was at the fork, what it is now where we merge to, and what the world made of it. */
function weigh({ table, id, doc, base }: OwnRow, now: Row | null, settle: Settle): { step: Step | null; clashes: Clash[] } {
  const row = `${table}/${id}`;
  const whole = (why: Clash["why"]): Clash => ({
    key: row, table, id, why,
    field: null,
    base: base as Value,
    reality: now as Value,
    world: doc as Value,
  });
  const verdict = (clash: Clash, step: Step) =>
    settle[clash.key] === undefined ? { step: null, clashes: [clash] }
    : { step: settle[clash.key] === "world" ? step : null, clashes: [] };

  if (!base) return { step: doc && { op: "add", row: doc }, clashes: [] };
  if (!doc) {
    if (!now) return { step: null, clashes: [] };
    if (same(now as Value, base as Value)) return { step: { op: "remove" }, clashes: [] };
    return verdict(whole("removed-in-world"), { op: "remove" });
  }
  const ours = [...differences(base, doc)];
  if (ours.length === 0) return { step: null, clashes: [] };
  if (!now) return verdict(whole("removed-in-reality"), { op: "add", row: doc });

  const patch: Fields = {};
  const clashes: Clash[] = [];
  for (const [field, was, want] of ours) {
    if (same(now[field], want)) continue;
    const key = `${row}/${field}`;
    if (same(now[field], was) || settle[key] === "world") patch[field] = want;
    else if (settle[key] === undefined) {
      clashes.push({
        key, table, id, field,
        base: was ?? null,
        reality: now[field] ?? null,
        world: want ?? null,
        why: "both-changed",
      });
    }
  }
  return { step: Object.keys(patch).length > 0 ? { op: "change", patch } : null, clashes };
}

/** Where a world merges to: whatever it was opened from. */
const targetOf = (ctx: AnyCtx, env: Env, world: WorldInfo): Timeline =>
  world.parent ? new World(ctx, env, world.parent) : new Reality(ctx, env);

async function weighAll(ctx: AnyCtx, env: Env, world: WorldInfo, target: Timeline, settle: Settle) {
  const rows = (await ctx.runQuery(env.component.rows.own, { world: world.id })) as OwnRow[];
  const weighed = await Promise.all(
    rows.map(async (row) => ({ ...row, ...weigh(row, row.base && (await target.get(row.table, row.id)), settle) })),
  );
  return { steps: weighed.filter((one) => one.step !== null), clashes: weighed.flatMap((one) => one.clashes) };
}

export async function preview(ctx: AnyCtx, env: Env, id: string): Promise<{ clashes: Clash[] }> {
  const world = await findWorld(ctx, env, id);
  const { clashes } = await weighAll(ctx, env, world, targetOf(ctx, env, world), {});
  return { clashes };
}

export async function merge(ctx: AnyCtx, env: Env, id: string, settle: Settle): Promise<MergeResult> {
  const { component } = env;
  const world = await findWorld(ctx, env, id);
  if (world.kind === "dream") {
    throw new ElsewhereError("DREAMS_DO_NOT_MERGE", `"${world.name}" is a dream. Do the same in a decision world and merge that.`);
  }
  const target = targetOf(ctx, env, world);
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

export { step };
