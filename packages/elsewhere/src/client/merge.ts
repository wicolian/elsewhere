import type { FunctionHandle, FunctionReturnType } from "convex/server";
import type { GenericId } from "convex/values";
import { ElsewhereError } from "../errors.js";
import { newIds, rewrite } from "../ids.js";
import { deleteFile, dropFiles } from "./files.js";
import { findWorld, parentOf, type AnyCtx } from "./session.js";
import { undecided, weigh, type Choose, type OwnRow } from "./three-way.js";
import type { Env, Timeline } from "./timeline.js";
import type { Clash, MergeResult, WorldInfo } from "./types.js";
import { fieldsOf, same, type Fields, type Row } from "./values.js";

type Held = FunctionReturnType<Env["component"]["held"]["list"]>[number];
const isCall = ({ answer }: Held) => answer !== undefined;

/**
 * So many real rows can be read and changed one by one. Each is a question of its own, and Convex lets a function ask
 * 4,096. A stretch of a table is one question, and so is everything we do to the rows in it.
 */
const ONE_BY_ONE = 3500;

/** What a row is now where the world came from. Of the tables with very many, we read the stretch these rows are in. */
async function readerOf(ctx: AnyCtx, world: WorldInfo, target: Timeline, rows: OwnRow[]) {
  const read = (row: OwnRow) => target.get(row.table, row.id);
  const real = rows.filter(({ base }) => base);
  let left = real.length;
  if (world.parent || left <= ONE_BY_ONE) return read;

  const tables = new Map<string, string[]>();
  for (const { table, id } of real) {
    if (!tables.has(table)) tables.set(table, []);
    tables.get(table)!.push(id);
  }
  const found = new Map<string, Row>();
  for (const [table, ids] of [...tables].sort(([, a], [, b]) => b.length - a.length)) {
    if (left <= ONE_BY_ONE) break;
    left -= ids.length;
    ids.sort();
    const stretch = ctx.db
      .query(table)
      .withIndex("by_id", (q) => q.gte("_id", ids[0] as never).lte("_id", ids.at(-1) as never));
    for await (const row of stretch as AsyncIterable<Row>) found.set(row._id, row);
  }
  return async (row: OwnRow) => found.get(row.id) ?? (await read(row));
}

async function weighAll(ctx: AnyCtx, env: Env, world: WorldInfo, target: Timeline, choose: Choose) {
  const rows = (await ctx.runQuery(env.component.rows.own, { world: world.id })).flat() as OwnRow[];
  const nowOf = await readerOf(ctx, world, target, rows);
  // What goes out for real. Merging into another world, it goes on waiting there.
  const held = world.parent ? [] : await ctx.runQuery(env.component.held.list, { world: world.id });
  const weighed = await Promise.all(
    rows.map(async (row) => {
      const now = row.base && (await nowOf(row));
      return { ...row, now, ...weigh(env.schema, row, now, choose) };
    }),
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

  // Close it first. If no other world is open, nobody needs to know what the rows were before this.
  const moved = world.parent
    ? await ctx.runMutation(component.held.move, { from: id, to: world.parent })
    : null;
  const { litter } = await ctx.runMutation(component.worlds.close, { id, state: "merged" });

  const ids = new Map<string, string>();
  const rename = (from: string, to: string) => void (from !== to && ids.set(from, to));
  const added = await addRows(target, steps, ids, rename);
  const sent = moved ?? (await send(ctx, held, ids, rename));
  await fixRows(target, added, ids);
  const counts = await changeRows(target, steps, ids);
  await target.flush();
  if (litter) await dropFiles(ctx, env);
  return withIds({ ok: true, added: added.length, ...counts, sent }, ids);
}

type Steps = Awaited<ReturnType<typeof weighAll>>["steps"];
type Ids = ReadonlyMap<string, string>;
type Rename = (from: string, to: string) => void;

/** New rows first, oldest first, because everything else may point at them. Most only point at older ones. */
async function addRows(target: Timeline, steps: Steps, ids: Ids, rename: Rename) {
  const adds = steps.flatMap(({ table, step }) => (step?.op === "add" ? [{ table, row: step.row }] : []));
  adds.sort((a, b) => a.row._creationTime - b.row._creationTime);
  const added = [];
  for (const { table, row } of adds) {
    const now = rewrite(row, ids);
    const id = await target.adopt(table, now);
    rename(row._id, id);
    added.push({ table, row: now, id });
  }
  return added;
}

/** Now every new id is known. Fix the rows that pointed at something younger than themselves. */
async function fixRows(target: Timeline, added: Awaited<ReturnType<typeof addRows>>, ids: Ids) {
  for (const { table, row, id } of added) {
    const patch: Fields = {};
    for (const [field, value] of Object.entries(fieldsOf(row))) {
      const fixed = rewrite(value, ids);
      if (!same(value, fixed)) patch[field] = fixed;
    }
    if (Object.keys(patch).length > 0) await target.patch(table, id, patch);
  }
}

async function changeRows(target: Timeline, steps: Steps, ids: Ids) {
  const counts = { changed: 0, removed: 0 };
  for (const { table, id, step, read, now } of steps) {
    target.knows(id, now);
    if (step?.op === "change") {
      if (read) target.saw(id);
      await target.patch(table, id, rewrite(step.patch, ids));
      counts.changed++;
    } else if (step?.op === "remove") {
      await target.remove(table, id);
      counts.removed++;
    }
  }
  return counts;
}

/** Convex cannot hand on an object with more fields than this. */
const MOST_FIELDS = 1024;

/** With very many new rows the ids are there for the function that merges, but are left out of what it returns. */
function withIds(result: Omit<Extract<MergeResult, { ok: true }>, "ids">, ids: Ids): MergeResult {
  const enumerable = ids.size <= MOST_FIELDS;
  return Object.defineProperty(result, "ids", { value: Object.fromEntries(ids), enumerable }) as MergeResult;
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
async function send(ctx: AnyCtx, held: Held[], ids: Ids, rename: Rename) {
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
