import type {
  GenericDatabaseReader,
  GenericDataModel,
  PaginationOptions,
  PaginationResult,
} from "convex/server";
import { compareValues, convexToJson, jsonToConvex, type JSONValue, type Value } from "convex/values";
import { ElsewhereError } from "../errors.js";
import { toRowTest, type FilterPredicate, type RowTest } from "./filter.js";
import type { Place } from "./places.js";
import { copy, fieldAt, indexFields, type AnySchema, type Row } from "./values.js";

type Order = "asc" | "desc";
type Bound = { op: "eq" | "gt" | "gte" | "lt" | "lte"; field: string; value: Value | undefined };
/** Where a row sits in an index: the value of each indexed field, then its id. */
type Position = (Value | undefined)[];

const holds: Record<Bound["op"], (order: number) => boolean> = {
  eq: (order) => order === 0,
  gt: (order) => order > 0,
  gte: (order) => order >= 0,
  lt: (order) => order < 0,
  lte: (order) => order <= 0,
};

/** Notes down what `q => q.eq("a", 1).gt("b", 2)` asks for, so we can apply it to rows and pass it on to Convex. */
class RangeRecorder {
  constructor(readonly bounds: Bound[] = []) {}
  #and = (op: Bound["op"]) => (field: string, value: Value | undefined) =>
    new RangeRecorder([...this.bounds, { op, field, value }]);
  eq = this.#and("eq");
  gt = this.#and("gt");
  gte = this.#and("gte");
  lt = this.#and("lt");
  lte = this.#and("lte");
}

export type Source = {
  db: GenericDatabaseReader<GenericDataModel>;
  schema: AnySchema;
  table: string;
  /**
   * The rows this world sees differently from reality. `null` is a row that is not there. With a place, those that are
   * in that place here or in reality. A row that is in neither may come along, in any shape: it is out of range anyway.
   */
  changed: (place?: Place) => Promise<ReadonlyMap<string, Row | null>>;
  /** Told of every row the app gets to see. */
  saw: (id: string) => void;
};

type Plan = { index: string; bounds: Bound[]; order: Order; tests: RowTest[] };

/**
 * `ctx.db.query()` inside a world.
 *
 * It walks two sorted streams side by side: the real index, read lazily and skipping every row the world sees
 * differently, and those rows themselves, sorted in memory. Whoever comes first in index order goes out first.
 */
export class WorldQuery implements AsyncIterable<Row> {
  #iterator?: AsyncGenerator<Row>;

  constructor(
    private readonly source: Source,
    private readonly plan: Plan = { index: "by_creation_time", bounds: [], order: "asc", tests: [] },
  ) {}

  #with(more: Partial<Plan>) {
    return new WorldQuery(this.source, { ...this.plan, ...more });
  }

  // Building the query

  fullTableScan() {
    return this;
  }
  withIndex(index: string, range?: (q: RangeRecorder) => RangeRecorder) {
    return this.#with({ index, bounds: range?.(new RangeRecorder()).bounds ?? [] });
  }
  withSearchIndex(): never {
    throw new ElsewhereError(
      "NOT_IN_A_WORLD",
      "Text search only knows the real rows, so it cannot run inside a world. Read the rows with an index instead.",
    );
  }
  order(order: Order) {
    return this.#with({ order });
  }
  filter(predicate: FilterPredicate) {
    return this.#with({ tests: [...this.plan.tests, toRowTest(predicate)] });
  }

  // Running it

  async *[Symbol.asyncIterator](): AsyncGenerator<Row> {
    for await (const row of this.#rows()) {
      if (!this.#passes(row)) continue;
      this.source.saw(row._id);
      yield row;
    }
  }
  next() {
    return (this.#iterator ??= this[Symbol.asyncIterator]()).next();
  }
  async collect() {
    return await this.take(Infinity);
  }
  async take(n: number) {
    const rows: Row[] = [];
    if (n > 0) {
      for await (const row of this) if (rows.push(row) >= n) break;
    }
    return rows;
  }
  async first() {
    return (await this.take(1))[0] ?? null;
  }
  async unique() {
    const [row, second] = await this.take(2);
    if (second) {
      throw new Error(
        `unique() found more than one row in ${this.source.table}: ${row!._id}, ${second._id}, ...`,
      );
    }
    return row ?? null;
  }

  /**
   * Our cursors are index positions, so a page can start at a row that exists only in this world.
   *
   * On a screen a page runs again whenever its rows change, and then it must still end where the next one begins. For
   * real rows Convex remembers that end. It cannot for ours, so we ask the screen to split every new page: the halves
   * come back with an `endCursor`, and those stay where they are.
   */
  async paginate({
    numItems,
    cursor,
    endCursor,
    maximumRowsRead = Infinity,
  }: PaginationOptions): Promise<PaginationResult<Row>> {
    if (numItems === 0 && !endCursor && cursor !== END)
      return { page: [], isDone: false, continueCursor: cursor ?? START };
    const page: Row[] = [];
    const done = (continueCursor: string): PaginationResult<Row> => ({
      page,
      isDone: continueCursor === END,
      continueCursor,
      splitCursor: page.length > 1 ? this.#cursor(page[(page.length - 1) >> 1]!) : continueCursor,
      pageStatus: endCursor || continueCursor === END ? null : "SplitRecommended",
    });
    if (cursor === END) return done(END);

    const end = endCursor && endCursor !== END ? parse(endCursor) : null;
    let read = 0;
    for await (const row of this.#rows(cursor && cursor !== START ? this.#start(cursor) : undefined)) {
      if (end && this.#compare(this.#position(row), end) > 0) return done(endCursor!);
      read++;
      if (this.#passes(row)) {
        this.source.saw(row._id);
        page.push(row);
      }
      // With an end cursor the page is everything up to it, however long that is.
      if (!endCursor && (page.length >= numItems || read >= maximumRowsRead)) return done(this.#cursor(row));
    }
    return done(endCursor ?? END);
  }

  /** Cursors come back from the browser, so anyone can make one up. It must not lead out of the range we were given. */
  #start(cursor: string): Position {
    const position = parse(cursor);
    if (
      position.length !== this.#fields.length + 1 ||
      !this.#inBounds((field) => position[this.#fields.indexOf(field)])
    ) {
      throw new Error("InvalidCursor: this cursor is not from this query.");
    }
    return position;
  }

  // The two streams

  /** Every row in range, in order, before filters. */
  async *#rows(after?: Position): AsyncGenerator<Row> {
    const { index, bounds, order } = this.plan;
    const changed = await this.source.changed(this.#place);
    const isNext = (row: Row) => !after || this.#compare(this.#position(row), after) > 0;

    const ours = [...changed.values()]
      .filter((row): row is Row => row !== null)
      .filter((row) => this.#inBounds((field) => fieldAt(row, field)) && isNext(row))
      .map((row) => ({ row, position: this.#position(row) }))
      .sort((a, b) => this.#compare(a.position, b.position));
    let i = 0;

    for (const range of after ? this.#rangesAfter(after) : [bounds]) {
      const real = this.source.db
        .query(this.source.table)
        .withIndex(index as never, (q) => range.reduce((q, b) => (q as any)[b.op](b.field, b.value), q))
        .order(order);
      for await (const row of real as AsyncIterable<Row>) {
        if (changed.has(row._id) || !isNext(row)) continue;
        const position = this.#position(row);
        while (i < ours.length && this.#compare(ours[i]!.position, position) < 0) yield copy(ours[i++]!.row);
        yield row;
      }
    }
    while (i < ours.length) yield copy(ours[i++]!.row);
  }

  /**
   * The index ranges that together hold everything after a position, nearest first. After (a: 1, b: 2) comes
   * a = 1, b > 2 and then a > 1. The last field keeps the position itself in, for rows that tie; `isNext` drops it.
   */
  #rangesAfter(after: Position): Bound[][] {
    const { bounds, order } = this.plan;
    const [beyond, ahead] = order === "asc" ? (["gt", "lt"] as const) : (["lt", "gt"] as const);
    const fixed = bounds.filter((b) => b.op === "eq").length;
    const limit = bounds.filter((b) => b.op.startsWith(ahead));
    const ranges: Bound[][] = [];
    for (let i = this.#fields.length - 1; i >= fixed; i--) {
      ranges.push([
        ...this.#fields.slice(0, i).map((field, j): Bound => ({ op: "eq", field, value: after[j] })),
        {
          op: i === this.#fields.length - 1 ? `${beyond}e` : beyond,
          field: this.#fields[i]!,
          value: after[i],
        },
        ...(i === fixed ? limit : []),
      ]);
    }
    return ranges.length > 0 ? ranges : [bounds];
  }

  /** `eq` on the first field of an index of the app stays in one place. Anything else can reach the whole table. */
  get #place(): Place | undefined {
    const first = this.plan.bounds[0];
    return first?.op === "eq" && !first.field.startsWith("_")
      ? { field: first.field, value: first.value }
      : undefined;
  }
  #fieldsMemo?: string[];
  get #fields() {
    return (this.#fieldsMemo ??= indexFields(this.source.schema, this.source.table, this.plan.index));
  }
  #inBounds = (read: (field: string) => Value | undefined) =>
    this.plan.bounds.every(({ op, field, value }) => holds[op](compareValues(read(field), value)));
  #passes = (row: Row) => this.plan.tests.every((test) => test(row));
  #position = (row: Row): Position => [...this.#fields.map((field) => fieldAt(row, field)), row._id];
  #cursor = (row: Row) => format(this.#position(row));

  /** Below zero when `a` goes out before `b`. */
  #compare(a: Position, b: Position) {
    for (let i = 0; i < a.length; i++) {
      const order = compareValues(a[i], b[i]);
      if (order !== 0) return this.plan.order === "asc" ? order : -order;
    }
    return 0;
  }
}

const START = "start";
const END = "end";
/** A missing field is an empty list, so it stays different from null. */
const format = (position: Position) =>
  JSON.stringify(position.map((v) => (v === undefined ? [] : [convexToJson(v)])));
const parse = (cursor: string): Position =>
  (JSON.parse(cursor) as JSONValue[][]).map(([v]) => (v === undefined ? undefined : jsonToConvex(v)));
