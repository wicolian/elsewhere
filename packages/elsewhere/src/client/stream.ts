import type { PaginationOptions, PaginationResult } from "convex/server";
import { copy } from "../ids.js";
import type { ReadLog } from "./reads.js";
import type { RowTest } from "./filter.js";
import type { Row } from "./values.js";

export const START = "start";
export const END = "end";

/** Rows in some order, and everything Convex lets an app do with them once it has asked. */
export abstract class RowStream implements AsyncIterable<Row> {
  #iterator?: AsyncGenerator<Row>;

  constructor(
    private readonly name: string,
    protected readonly tests: RowTest[],
    /** Told of every row the app gets to see. */
    private readonly saw: (id: string) => void,
    private readonly reads?: ReadLog,
  ) {}

  /** A row moved here by the world may be outside the range in both the old and the new real index. */
  protected ourRow(row: Row) {
    this.reads?.row(this.name, row._id);
    return copy(row);
  }

  /** Every row there is to go through, before filters: all, or those after a cursor. */
  protected abstract rows(after?: string): AsyncGenerator<Row>;
  /** Where a row is that just came out of `rows`. */
  protected abstract cursorOf(row: Row): string;
  protected abstract isAfter(row: Row, cursor: string): boolean;

  async *[Symbol.asyncIterator](): AsyncGenerator<Row> {
    for await (const row of this.rows()) {
      if (!this.#passes(row)) continue;
      this.saw(row._id);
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
      throw new Error(`unique() found more than one row in ${this.name}: ${row!._id}, ${second._id}, ...`);
    }
    return row ?? null;
  }

  /**
   * Our cursors say where a row is, so a page can start at a row that exists only in this world.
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
      splitCursor: page.length > 1 ? this.cursorOf(page[(page.length - 1) >> 1]!) : continueCursor,
      pageStatus: endCursor || continueCursor === END ? null : "SplitRecommended",
    });
    if (cursor === END) return done(END);

    let read = 0;
    for await (const row of this.rows(cursor && cursor !== START ? cursor : undefined)) {
      if (endCursor && endCursor !== END && this.isAfter(row, endCursor)) return done(endCursor);
      read++;
      if (this.#passes(row)) {
        this.saw(row._id);
        page.push(row);
      }
      // With an end cursor the page is everything up to it, however long that is.
      if (!endCursor && (page.length >= numItems || read >= maximumRowsRead)) return done(this.cursorOf(row));
    }
    return done(endCursor ?? END);
  }

  #passes = (row: Row) => this.tests.every((test) => test(row));
}

export const badCursor = () => new Error("InvalidCursor: this cursor is not from this query.");
