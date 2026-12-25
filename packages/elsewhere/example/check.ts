/**
 * The one check that matters most: do reads in a world say what a plain copy of the data would say?
 *
 * It makes random writes to reality and to nested worlds, keeps a real copy of every timeline in memory, and compares
 * random reads of each with that copy. Reality goes through Convex's own index code, so the model is checked too.
 */
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";
import { compareValues, type Value } from "convex/values";
import { api } from "./convex/_generated/api.js";

export type Item = FunctionReturnType<typeof api.lab.byId> & {};
type Plan = FunctionArgs<typeof api.lab.read>;
type Timeline = { world?: string; parent?: Timeline; rows: Map<string, Item>; base: Map<string, Item> };

export type Client = {
  query<F extends FunctionReference<"query">>(f: F, args: F["_args"]): Promise<F["_returnType"]>;
  mutation<F extends FunctionReference<"mutation">>(f: F, args: F["_args"]): Promise<F["_returnType"]>;
};

const FIELDS = {
  by_a: ["a"],
  by_a_b: ["a", "b"],
  by_c: ["deep.c", "a"],
  by_creation_time: [],
} satisfies Record<Plan["index"], string[]>;

const at = (row: Item, path: string) =>
  path.split(".").reduce((v: any, step) => v?.[step], row) as Value | undefined;
const equal = (a: unknown, b: unknown) => compareValues(a as Value | undefined, b as Value | undefined) === 0;

/** Random choices, rows and queries. With the same seed they are the same again, so a failure can be played again. */
export function dice(seed: number) {
  const random = mulberry(seed);
  const below = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]) => from[below(from.length)]!;
  const maybe = (chance: number) => random() < chance;
  const item = () => ({
    ...(maybe(0.8) && { a: below(4) }),
    b: maybe(0.2) ? null : pick(["x", "y", "é", "z"]),
    deep: { c: below(5) },
  });

  function plan(): Omit<Plan, "get"> {
    const index = pick(Object.keys(FIELDS) as Plan["index"][]);
    const bounds: Plan["bounds"] = [];
    for (const field of FIELDS[index]) {
      const value = () =>
        field === "b" ? pick(["x", "y", null]) : field === "a" && maybe(0.2) ? undefined : below(5);
      if (maybe(0.4)) bounds.push({ op: "eq", field, value: value() });
      else {
        if (maybe(0.5)) bounds.push({ op: pick(["gt", "gte"]), field, value: value() });
        if (maybe(0.5)) bounds.push({ op: pick(["lt", "lte"]), field, value: value() });
        break;
      }
    }
    return { index, bounds, order: pick(["asc", "desc"]), below: maybe(0.3) ? below(6) : null };
  }
  return { random, below, pick, maybe, item, plan };
}

/** `tidy` lets cleaning up happen where it does not happen by itself, as in tests. */
export async function check(
  client: Client,
  { seed, steps, tidy }: { seed: number; steps: number; tidy?: () => Promise<void> },
) {
  const { random, below, pick, maybe, item, plan } = dice(seed);
  const seen = { writes: 0, reads: 0, pages: 0, worlds: 0, merges: 0, clashes: 0, refreshes: 0 };

  function expect(what: string, plan: unknown, got: Item[], want: Item[]) {
    if (equal(got, want)) return;
    throw new Error(
      `seed ${seed}: ${what} differs\n${JSON.stringify(plan)}\ngot  ${JSON.stringify(got)}\nwant ${JSON.stringify(want)}`,
    );
  }

  async function write(line: Timeline) {
    const ids = [...line.rows.keys()];
    const writes: FunctionArgs<typeof api.lab.write>["writes"] = [];
    const next = new Map(line.rows);
    for (let n = 1 + below(5); n > 0; n--) {
      const id = pick(ids) as Item["_id"];
      const row = id && next.get(id);
      if (!row || maybe(0.3)) writes.push({ op: "insert", item: item() });
      else if (maybe(0.2)) {
        writes.push({ op: "delete", id });
        next.delete(id);
      } else if (maybe(0.3)) {
        const to = item();
        writes.push({ op: "replace", id, item: to });
        next.set(id, { ...to, _id: id, _creationTime: row._creationTime } as Item);
      } else {
        const { a: _, ...rest } = row;
        const a = maybe(0.2) ? null : below(4);
        writes.push({ op: "patch", id, a });
        next.set(id, { ...rest, ...(a !== null && { a }) } as Item);
      }
    }
    const added = await client.mutation(api.lab.write, { writes, world: line.world });
    for (const row of added) next.set(row!._id, row!);
    line.rows = next;
    seen.writes += writes.length;
  }

  /** Every random choice is made before the first await, so reads can run side by side and still be played again. */
  async function read(line: Timeline) {
    const asked = plan();
    const take = maybe(0.5) ? 1000 : below(6);
    const size = maybe(0.5) ? 1 + below(4) : null;
    const id = pick([...reality.rows.keys(), ...line.rows.keys()]) as Item["_id"];
    const key = (row: Item) => [...FIELDS[asked.index].map((f) => at(row, f)), row._creationTime, row._id];
    const holds = { eq: [0], gt: [1], gte: [0, 1], lt: [-1], lte: [-1, 0] };
    const want = [...line.rows.values()]
      .filter((row) =>
        asked.bounds.every((b) => holds[b.op].includes(Math.sign(compareValues(at(row, b.field), b.value)))),
      )
      .filter((row) => asked.below === null || row.deep.c < asked.below)
      .sort((x, y) => {
        const [a, b] = [key(x), key(y)];
        const i = a.findIndex((v, i) => !equal(v, b[i]));
        return (i < 0 ? 0 : compareValues(a[i], b[i])) * (asked.order === "asc" ? 1 : -1);
      });

    const { page } = await client.query(api.lab.read, { ...asked, get: { take }, world: line.world });
    expect("take", { ...asked, take }, page, want.slice(0, take));
    seen.reads++;

    if (size !== null) {
      const all: Item[] = [];
      for (let cursor: string | null = null; ;) {
        const get = { page: size, cursor, endCursor: null };
        const one: FunctionReturnType<typeof api.lab.read> = await client.query(api.lab.read, {
          ...asked,
          get,
          world: line.world,
        });
        // The same page asked for by its two ends, as a live paginated query does after its first load.
        const again = await client.query(api.lab.read, {
          ...asked,
          get: { ...get, endCursor: one.continueCursor },
          world: line.world,
        });
        expect("a page between two cursors", { ...asked, get }, again.page, one.page);
        all.push(...one.page);
        seen.pages++;
        if (one.isDone) break;
        cursor = one.continueCursor;
      }
      expect("pages", { ...asked, size }, all, want);
    }

    if (id)
      expect(
        "get",
        id,
        [await client.query(api.lab.byId, { id, world: line.world })] as Item[],
        [line.rows.get(id) ?? null] as Item[],
      );
  }

  /** Three ways, field by field, on the copies. Returns null on a clash. */
  function mergeModel(line: Timeline, to: Map<string, Item>) {
    const next = new Map(to);
    for (const id of new Set([...line.base.keys(), ...line.rows.keys()])) {
      const [base, ours, theirs] = [line.base.get(id), line.rows.get(id), to.get(id)];
      if (equal(base, ours)) continue;
      if (!base) next.set(id, ours!);
      else if (!ours) {
        if (theirs && !equal(theirs, base)) return null;
        next.delete(id);
      } else if (!theirs) return null;
      else {
        const row: Record<string, unknown> = { ...theirs };
        for (const field of ["a", "b", "deep"] as const) {
          if (equal(ours[field], base[field]) || equal(ours[field], theirs[field])) continue;
          if (!equal(theirs[field], base[field])) return null;
          if (ours[field] === undefined) delete row[field];
          else row[field] = ours[field];
        }
        next.set(id, row as Item);
      }
    }
    return next;
  }

  /**
   * What a refresh leaves in the world: the parent's rows as they are now, with the world's own changes on top. `base`
   * follows, except where both sides changed the same thing. There it stays, so the clash stays.
   */
  function refreshModel(line: Timeline, now: Map<string, Item>) {
    const rows = new Map(now);
    const base = new Map(now);
    for (const id of new Set([...line.base.keys(), ...line.rows.keys()])) {
      const [was, ours, theirs] = [line.base.get(id), line.rows.get(id), now.get(id)];
      if (equal(was, ours)) continue;
      if (was && ours && theirs) {
        const [row, before]: Record<string, unknown>[] = [{ ...theirs }, { ...theirs }];
        for (const field of ["a", "b", "deep"] as const) {
          if (equal(ours[field], was[field]) || equal(ours[field], theirs[field])) continue;
          row![field] = ours[field];
          if (!equal(theirs[field], was[field])) before![field] = was[field];
        }
        for (const side of [row!, before!]) if (side.a === undefined) delete side.a;
        rows.set(id, row as Item);
        base.set(id, before as Item);
      } else {
        // The whole row was added or removed on one side.
        ours ? rows.set(id, ours) : rows.delete(id);
        const agreed = !ours && !theirs;
        was && !agreed ? base.set(id, was) : base.delete(id);
      }
    }
    line.rows = rows;
    line.base = base;
  }

  const reality: Timeline = { rows: new Map(), base: new Map() };
  let lines = [reality];
  const close = (gone: Timeline) => {
    const dead = new Set([gone]);
    for (const line of lines) if (line.parent && dead.has(line.parent)) dead.add(line);
    lines = lines.filter((line) => !dead.has(line));
  };

  // Rows left by an earlier run are part of reality too.
  const start = await client.query(api.lab.read, {
    index: "by_creation_time",
    bounds: [],
    order: "asc",
    below: null,
    get: { take: 5000 },
  });
  for (const row of start.page) reality.rows.set(row._id, row);

  for (let step = 0; step < steps; step++) {
    await tidy?.();
    const line = pick(lines);
    const dice = random();
    if (dice < 0.4) await write(line);
    else if (dice < 0.8) await Promise.all(lines.map(read));
    else if (dice < 0.92 && lines.length < 7) {
      const world = await client.mutation(api.worlds.open, { name: `w${step}`, from: line.world });
      lines.push({ world, parent: line, rows: new Map(line.rows), base: new Map(line.rows) });
      seen.worlds++;
    } else if (line.world && dice < 0.945) {
      // Nothing may change about what a merge would say, and worlds opened from this one must not notice.
      const clashes = async () =>
        (await client.query(api.worlds.preview, { id: line.world! })).clashes.map(({ key }) => key).sort();
      const before = await clashes();
      await client.mutation(api.worlds.refresh, { id: line.world });
      refreshModel(line, line.parent!.rows);
      if (!equal(before, await clashes())) throw new Error(`seed ${seed}: a refresh changed the clashes`);
      seen.refreshes++;
      await Promise.all(lines.map(read));
    } else if (line.world && dice < 0.975) {
      const next = mergeModel(line, line.parent!.rows);
      const clashes = (await client.query(api.worlds.preview, { id: line.world })).clashes;
      const result = await client.mutation(api.worlds.merge, { id: line.world });
      if (result.ok !== (next !== null) || result.ok !== (clashes.length === 0))
        throw new Error(`seed ${seed}: merge said ${JSON.stringify(result)}`);
      if (result.ok) {
        const rows = new Map<string, Item>();
        for (const [old, row] of next!) {
          const id = (result.ids[old] ?? old) as Item["_id"];
          const now = id === old ? row : (await client.query(api.lab.byId, { id }))!;
          rows.set(id, { ...row, _id: id, _creationTime: now._creationTime });
        }
        line.parent!.rows = rows;
        close(line);
        seen.merges++;
      } else {
        seen.clashes++;
      }
      await read(line.parent!);
    } else if (line.world) {
      await client.mutation(api.worlds.discard, { id: line.world });
      close(line);
    }
  }
  await Promise.all(lines.map(read));
  for (const line of lines)
    if (line.parent === reality) await client.mutation(api.worlds.discard, { id: line.world! });
  return seen;
}

/** A small random number generator with a seed. */
function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
