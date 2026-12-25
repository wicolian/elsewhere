import type { GenericDatabaseReader, GenericDataModel } from "convex/server";
import type { Value } from "convex/values";
import { notHere } from "../errors.js";
import { copy } from "../ids.js";
import { toRowTest, type FilterPredicate, type RowTest } from "./filter.js";
import type { Place } from "./places.js";
import {
  compare,
  format,
  isWithin,
  parse,
  placeOf,
  positionOf,
  type Bound,
  type Order,
  type Position,
  type Range,
} from "./range.js";
import type { ReadLog } from "./reads.js";
import { SearchRecorder, WorldSearch } from "./search.js";
import { badCursor, RowStream } from "./stream.js";
import { indexFields, type AnySchema, type Row } from "./values.js";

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
  /** The app knows how a search ranks the rows of a world, and that is fine. */
  search?: boolean;
  /** Where to note down what was looked at, if somebody wants to know. */
  reads?: ReadLog | undefined;
};

type Plan = { index: string; bounds: Bound[]; order: Order; tests: RowTest[] };

const EVERYTHING: Plan = { index: "by_creation_time", bounds: [], order: "asc", tests: [] };

/**
 * `ctx.db.query()` inside a world.
 *
 * It walks two sorted streams side by side: the real index, read lazily and skipping every row the world sees
 * differently, and those rows themselves, sorted in memory. Whoever comes first in index order goes out first.
 */
export class WorldQuery extends RowStream {
  constructor(
    private readonly source: Source,
    private readonly plan = EVERYTHING,
  ) {
    super(source.table, plan.tests, source.saw);
  }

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
  withSearchIndex(index: string, build: (q: SearchRecorder) => SearchRecorder) {
    if (!this.source.search) {
      throw notHere(
        "Convex does not tell how it ranks the rows it finds, and those of a world can only be put among them by a simpler measure",
        "Read the rows with an index, or say that this is fine: createElsewhere(components.elsewhere, schema, { allow: { search: true } }).",
      );
    }
    const { field, text, filters } = build(new SearchRecorder());
    return new WorldSearch(this.source, { index, field, text, filters });
  }
  order(order: Order) {
    return this.#with({ order });
  }
  filter(predicate: FilterPredicate) {
    return this.#with({ tests: [...this.plan.tests, toRowTest(predicate)] });
  }

  // Its cursors are index positions

  protected cursorOf = (row: Row) => format(positionOf(this.#range, row));
  protected isAfter = (row: Row, cursor: string) =>
    compare(this.#range, positionOf(this.#range, row), parse(cursor)) > 0;

  /** Cursors come back from the browser, so anyone can make one up. It must not lead out of the range we were given. */
  #start(cursor: string): Position {
    const position = parse(cursor);
    const isOurs = position.length === this.#range.fields.length + 1 && isWithin(this.#range, position);
    if (!isOurs) throw badCursor();
    return position;
  }

  // The two streams

  /** Every row in range, in order. */
  protected async *rows(cursor?: string): AsyncGenerator<Row> {
    const range = this.#range;
    const after = cursor === undefined ? undefined : this.#start(cursor);
    const reached = this.source.reads?.range(this.source.table, range, after);
    const changed = await this.source.changed(placeOf(range));
    const isNext = (position: Position) => !after || compare(range, position, after) > 0;

    const ours = [...changed.values()]
      .filter((row): row is Row => row !== null)
      .map((row) => ({ row, position: positionOf(range, row) }))
      .filter(({ position }) => isWithin(range, position) && isNext(position))
      .sort((a, b) => compare(range, a.position, b.position));
    let i = 0;

    for (const bounds of after ? this.#rangesAfter(after) : [range.bounds]) {
      const real = this.source.db
        .query(this.source.table)
        .withIndex(this.plan.index as never, (q) =>
          bounds.reduce((q, b) => (q as any)[b.op](b.field, b.value), q),
        )
        .order(range.order);
      for await (const row of real as AsyncIterable<Row>) {
        if (changed.has(row._id)) continue;
        const position = positionOf(range, row);
        if (!isNext(position)) continue;
        for (; i < ours.length && compare(range, ours[i]!.position, position) < 0; i++) {
          reached?.(ours[i]!.position);
          yield copy(ours[i]!.row);
        }
        reached?.(position);
        yield row;
      }
    }
    for (; i < ours.length; i++) {
      reached?.(ours[i]!.position);
      yield copy(ours[i]!.row);
    }
    reached?.("the end");
  }

  /**
   * The index ranges that together hold everything after a position, nearest first. After (a: 1, b: 2) comes
   * a = 1, b > 2 and then a > 1. The last field keeps the position itself in, for rows that tie; `isNext` drops it.
   */
  #rangesAfter(after: Position): Bound[][] {
    const { fields, bounds, order } = this.#range;
    const [beyond, ahead] = order === "asc" ? (["gt", "lt"] as const) : (["lt", "gt"] as const);
    const fixed = bounds.filter((b) => b.op === "eq").length;
    const limit = bounds.filter((b) => b.op.startsWith(ahead));
    const ranges: Bound[][] = [];
    for (let i = fields.length - 1; i >= fixed; i--) {
      ranges.push([
        ...fields.slice(0, i).map((field, j): Bound => ({ op: "eq", field, value: after[j] })),
        {
          op: i === fields.length - 1 ? `${beyond}e` : beyond,
          field: fields[i]!,
          value: after[i],
        },
        ...(i === fixed ? limit : []),
      ]);
    }
    return ranges.length > 0 ? ranges : [bounds];
  }

  #rangeMemo?: Range;
  get #range(): Range {
    const { index, bounds, order } = this.plan;
    return (this.#rangeMemo ??= {
      fields: indexFields(this.source.schema, this.source.table, index),
      bounds,
      order,
    });
  }
}
