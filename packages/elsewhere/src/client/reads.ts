import type { FunctionArgs } from "convex/server";
import { convexToJson, type Value } from "convex/values";
import { isSamePlace, placeAmong, type Place } from "./places.js";
import { compare, format, isWithin, parse, placeOf, positionOf, type Position, type Range } from "./range.js";
import { fitOf, type Asked } from "./search.js";
import type { AnyCtx } from "./session.js";
import { undecided, weigh, type OwnRow } from "./three-way.js";
import { chunks, type Env } from "./timeline.js";
import type { Clash, WorldInfo } from "./types.js";
import { fieldAt, same, withAt, type AnySchema, type Row } from "./values.js";

// What the functions of a world looked at. A decision was made on that, so if some of it is different when the world
// merges, somebody has to know. Convex checks the same for a single mutation, which is what makes it serializable.

/** A stretch of an index that was read, from after one position up to another. Without those there was no end to it. */
type Stretch = Range & { after?: string; upTo?: string };
/** What a function looked at in one table. */
type Looked = {
  table: string;
  ids: string[];
  stretches: Stretch[];
  searches: Omit<Asked, "index">[];
};
/** A row the world had looked at when a refresh put another in its place. `was` is what it had seen. */
type Outdated = { table: string; id: string; was: Row | null };
export type Read = Looked | Outdated;

const isOutdated = (read: Read): read is Outdated => "was" in read;

/** With more than this of one table, we say that a function looked at all of it. */
const MOST_IDS = 1000;
const MOST_STRETCHES = 100;
const EVERYTHING: Stretch = { fields: [], bounds: [], order: "asc" };

/** Notes down what was looked at. */
export class ReadLog {
  #tables = new Map<string, Looked>();

  #in(table: string): Looked {
    let looked = this.#tables.get(table);
    if (!looked) this.#tables.set(table, (looked = { table, ids: [], stretches: [], searches: [] }));
    return looked;
  }

  row(table: string, id: string) {
    this.#in(table).ids.push(id);
  }
  search(table: string, { field, text, filters }: Asked) {
    this.#in(table).searches.push({ field, text, filters });
  }
  /** Returns what to call with each position that was reached. A query that is dropped halfway has seen no more. */
  range(table: string, range: Range, after?: Position) {
    const stretch: Stretch = { ...range, ...(after && { after: format(after) }) };
    this.#in(table).stretches.push(stretch);
    return (position: Position | "the end") => {
      if (position === "the end") delete stretch.upTo;
      else stretch.upTo = format(position);
    };
  }
  /** What another function looked at. */
  add(reads: Read[]) {
    for (const read of reads) {
      if (isOutdated(read)) continue;
      const mine = this.#in(read.table);
      mine.ids.push(...read.ids);
      mine.stretches.push(...read.stretches);
      mine.searches.push(...read.searches);
    }
  }

  /** One for each table, and nothing twice. */
  get all(): Looked[] {
    return [...this.#tables.values()].map(({ table, ids, stretches, searches }) => ({
      table,
      ids: once(ids),
      stretches: once(stretches),
      searches: once(searches),
    }));
  }
  /** The same, short enough to keep for every function. */
  get inShort(): Looked[] {
    return this.all.map((looked) =>
      looked.ids.length > MOST_IDS || looked.stretches.length + looked.searches.length > MOST_STRETCHES
        ? { table: looked.table, ids: [], stretches: [EVERYTHING], searches: [] }
        : looked,
    );
  }
}

const once = <T>(all: T[]): T[] => [
  ...new Map(all.map((one) => [JSON.stringify(convexToJson(one as Value)), one])).values(),
];

/** Is this row, as it was or as it is now, one that was looked at? */
function looksAt({ ids, stretches, searches }: Looked): (row: Row | null) => boolean {
  const known = new Set(ids);
  const tests = [
    ...stretches.map((stretch) => {
      const [after, upTo] = [stretch.after, stretch.upTo].map((at) => (at ? parse(at) : undefined));
      return (row: Row) => {
        const position = positionOf(stretch, row);
        return (
          isWithin(stretch, position) &&
          (!after || compare(stretch, position, after) > 0) &&
          (!upTo || compare(stretch, position, upTo) <= 0)
        );
      };
    }),
    ...searches.map((asked) => {
      const fit = fitOf(asked);
      return (row: Row) => fit(row) > 0;
    }),
  ];
  return (row) => row !== null && (known.has(row._id) || tests.some((test) => test(row)));
}

type Only = FunctionArgs<Env["component"]["rows"]["changes"]>["only"];

/** So many questions about one table. For more, it is cheaper to ask what changed in all of it. */
const ASKS = 16;
const IDS = 500;

/** What to ask about a table: what changed in the places that were looked at, and which of the rows asked for by id. */
function questions(schema: AnySchema, { table, ids, stretches, searches }: Looked): Only[] {
  const everything = [undefined];
  const places: Place[] = [];
  const looked = [
    ...stretches.map(placeOf),
    ...searches.map(({ filters }) => placeAmong(schema, table, filters)),
  ];
  for (const place of looked) {
    if (!place || places.length > ASKS) return everything;
    if (!places.some((one) => isSamePlace(one, place))) places.push(place);
  }
  const rows = Array.from({ length: Math.ceil(ids.length / IDS) }, (_, n) => ({
    ids: ids.slice(n * IDS, (n + 1) * IDS),
  }));
  return places.length + rows.length > ASKS ? everything : [...places, ...rows];
}

/** A row that is not what it was when a world left. If it `isRead`, that matters. */
type Suspect = {
  saved?: boolean;
  table: string;
  id: string;
  was: Row | null;
  isRead: (now: Row | null) => boolean;
};

/** The rows a world may have looked at that were changed since where it came from, by somebody else. */
export async function suspectsOf(ctx: AnyCtx, { component, schema }: Env, world: WorldInfo) {
  const suspects = new Map<string, Suspect>();
  if (!world.checkReads) return [];
  const reads = (await ctx.runQuery(component.reads.list, { world: world.id })).flat() as Read[];
  // A decision after a refresh can depend on a second version of the same row.
  const saved: Suspect[] = [];
  const last = new Map<string, number>();
  for (const [n, read] of reads.entries()) {
    if (!isOutdated(read)) continue;
    last.set(read.id, n);
    saved.push({ ...read, saved: true, isRead: () => true });
  }

  const log = new ReadLog();
  log.add(reads);
  for (const looked of log.all) {
    const { table } = looked;
    const isLookedAt = looksAt(looked);
    for (const only of questions(schema, looked)) {
      const asked = { world: world.id, table, only, asFound: true };
      for (const { id, doc: was } of (await ctx.runQuery(component.rows.changes, asked)).flat())
        if (!suspects.has(id)) {
          const since = last.get(id);
          const seen = since === undefined ? isLookedAt : afterRefresh(reads.slice(since + 1), table);
          suspects.set(id, { table, id, was, isRead: (now) => seen(was) || seen(now) });
        }
    }
  }
  return [...saved, ...suspects.values()];
}

function afterRefresh(reads: Read[], table: string) {
  const log = new ReadLog();
  log.add(reads.filter((read) => read.table === table));
  const [looked] = log.all;
  return looked ? looksAt(looked) : () => false;
}

/** What a world looked at that is different now. */
export async function brokenReads(suspects: Suspect[], nowOf: (row: Suspect) => Promise<Row | null>) {
  const all = await Promise.all(suspects.map(async (one) => ({ ...one, now: await nowOf(one) })));
  return all.filter(({ was, now, isRead }) => !same(was as Value, now as Value) && isRead(now));
}
type Broken = Awaited<ReturnType<typeof brokenReads>>[number];

/** As clashes, without those that are asked about anyway because the world changed the same thing. */
export function readClashes(schema: AnySchema, broken: Broken[], own: OwnRow[]): Clash[] {
  const changed = new Map(own.map((row) => [row.id, row]));
  const asked = new Set<string>();
  return broken
    .filter(({ id, was, now }) => {
      const mine = changed.get(id);
      return !mine || !isAsked(weigh(schema, mine, now, undecided).clashes, was, now);
    })
    .filter(({ id }) => !asked.has(id) && asked.add(id))
    .map(({ table, id, was, now }) => {
      const mine = changed.get(id);
      const sides = { base: was as Value, reality: now as Value, world: (mine ? mine.doc : was) as Value };
      return { key: `reads/${table}/${id}`, table, id, field: null, ...sides, why: "read-changed" };
    });
}

/** Are these clashes about everything that is different now? */
function isAsked(clashes: Clash[], was: Row | null, now: Row | null): boolean {
  if (clashes.some(({ field }) => field === null)) return true;
  if (!was || !now) return false;
  const settled = clashes
    .map(({ field }) => field!)
    .reduce((row, field) => withAt(row, field.split("."), fieldAt(now, field)), was);
  return same(settled as Value, now as Value);
}

export async function noteReads(ctx: AnyCtx, { component }: Env, world: string, reads: Read[]) {
  for (const some of chunks(reads)) await ctx.runMutation(component.reads.note, { world, reads: some });
}

/** What was decided on in a world is now part of the one it merges into. What was outdated has been settled. */
export async function handOnReads(ctx: AnyCtx, env: Env, { id, parent }: WorldInfo) {
  const reads = (await ctx.runQuery(env.component.reads.list, { world: id })).flat() as Read[];
  await noteReads(
    ctx,
    env,
    parent!,
    reads.filter((read) => !isOutdated(read)),
  );
}
