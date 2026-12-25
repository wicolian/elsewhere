import { copy } from "../ids.js";
import { toRowTest, type FilterPredicate, type RowTest } from "./filter.js";
import { placeAmong } from "./places.js";
import type { Source } from "./query.js";
import { badCursor, RowStream } from "./stream.js";
import { fieldAt, same, type Row } from "./values.js";
import type { Value } from "convex/values";

type Filter = { field: string; value?: Value | undefined };
/** What a search asked for. */
export type Asked = { index: string; field: string; text: string; filters: Filter[] };

/** Notes down what `q => q.search("text", "soup").eq("zone", 1)` asks for. */
export class SearchRecorder {
  constructor(
    readonly field = "",
    readonly text = "",
    readonly filters: Filter[] = [],
  ) {}
  search = (field: string, text: string) => new SearchRecorder(field, text, this.filters);
  eq = (field: string, value: Value | undefined) =>
    new SearchRecorder(this.field, this.text, [...this.filters, { field, value }]);
}

/** The words of a text as Convex's index has them. */
const wordsOf = (text: Value | undefined) =>
  typeof text === "string" ? (text.toLowerCase().match(/[\p{Alphabetic}\p{N}]+/gu) ?? []) : [];

/**
 * How well a text fits, or 0. As in Convex one word is enough, and the last may be only the beginning of one, because
 * somebody is still typing it. More of the words is better, and then a text with little else in it.
 */
function fit(text: Value | undefined, asked: string[]): number {
  const isLast = (n: number) => n === asked.length - 1;
  const words = wordsOf(text);
  const fits = (word: string, n: number) => (at: string) => (isLast(n) ? at.startsWith(word) : at === word);
  const found = asked.filter((word, n) => words.some(fits(word, n)));
  if (found.length === 0) return 0;
  return (
    found.length + words.filter((at) => asked.some((word, n) => fits(word, n)(at))).length / words.length / 2
  );
}

/** Whether a row can be in what this search finds, and how well it fits if it is. */
export const fitOf = ({ field, text, filters }: Omit<Asked, "index">) => {
  const asked = wordsOf(text);
  return (row: Row): number =>
    filters.every(({ field, value }) => same(fieldAt(row, field), value))
      ? fit(fieldAt(row, field), asked)
      : 0;
};

/**
 * Text search in a world. The real rows come in the order Convex gives them, without those the world sees differently.
 * How it scored them it does not say, and that depends on every row in the table anyway. So a row of the world goes in
 * front of the first real one that fits worse by our own simpler measure.
 */
export class WorldSearch extends RowStream {
  /** How many rows came out up to this one, which is all there is to say about its place. */
  readonly #places = new WeakMap<Row, number>();

  constructor(
    private readonly source: Source,
    private readonly asked: Asked,
    tests: RowTest[] = [],
  ) {
    super(source.table, tests, source.saw);
  }

  filter(predicate: FilterPredicate) {
    return new WorldSearch(this.source, this.asked, [...this.tests, toRowTest(predicate)]);
  }

  protected async *rows(after?: string): AsyncGenerator<Row> {
    const skipped = after === undefined ? 0 : Number(after);
    if (!Number.isInteger(skipped)) throw badCursor();
    let place = 0;
    for await (const row of this.#all()) {
      if (++place <= skipped) continue;
      this.#places.set(row, place);
      yield row;
    }
  }
  protected cursorOf = (row: Row) => String(this.#places.get(row));
  protected isAfter = (row: Row, cursor: string) => this.#places.get(row)! > Number(cursor);

  async *#all(): AsyncGenerator<Row> {
    const { index, field, text, filters } = this.asked;
    const { db, schema, table, reads } = this.source;
    reads?.search(table, this.asked);
    const changed = await this.source.changed(placeAmong(schema, table, filters));
    const fitsHow = fitOf(this.asked);

    const ours = [...changed.values()]
      .filter((row): row is Row => row !== null)
      .map((row) => ({ row, fit: fitsHow(row) }))
      .filter(({ fit }) => fit > 0)
      .sort((a, b) => b.fit - a.fit || b.row._creationTime - a.row._creationTime);
    let i = 0;

    const real = db
      .query(table)
      .withSearchIndex(index as never, (q) =>
        filters.reduce((q, one) => (q as any).eq(one.field, one.value), (q as any).search(field, text)),
      );
    for await (const row of real as AsyncIterable<Row>) {
      if (changed.has(row._id)) continue;
      const theirs = fitsHow(row);
      while (i < ours.length && ours[i]!.fit > theirs) yield copy(ours[i++]!.row);
      yield row;
    }
    while (i < ours.length) yield copy(ours[i++]!.row);
  }
}
