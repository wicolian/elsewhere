import { convexToJson, type Value } from "convex/values";
import type { Place } from "./places.js";
import { chunks, type Env, type RawCtx, type Timeline } from "./timeline.js";
import { copy, fieldsOf, type Fields, type Row } from "./values.js";

/** A world: the real tables, seen through everything that is different here. */
export class World implements Timeline {
  /** What the component said. */
  #asked = new Map<string, Promise<Map<string, Row | null>>>();
  /** What this function wrote since. */
  #dirty = new Map<string, { table: string; id: string; doc: Row | null; base: Row | null }>();
  #line: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly raw: RawCtx,
    private readonly env: Env,
    readonly id: string,
  ) {}

  /** One thing at a time, in the order asked, as Convex does. Two patches at once to one row must both land. */
  #inOrder<T>(run: () => Promise<T>): Promise<T> {
    const turn = this.#line.then(run);
    this.#line = turn.catch(() => {});
    return turn;
  }

  /** The rows of a table that differ from reality, or those that matter to one place. A new map every time. */
  changed(table: string, place?: Place) {
    return this.#inOrder(async () => {
      const rows = new Map(await this.#ask(table, place && { field: place.field, value: place.value }));
      for (const [id, row] of this.#dirty) if (row.table === table) rows.set(id, row.doc);
      return rows;
    });
  }

  /** One component call for each question, then remembered. */
  #ask(table: string, only?: { id: string } | Place) {
    const question = JSON.stringify([table, only && convexToJson(only as Value)]);
    let rows = this.#asked.get(question);
    if (!rows) {
      rows = this.raw
        .runQuery(this.env.component.rows.changes, { world: this.id, table, only })
        .then((found) => new Map(found.map(({ id, doc }) => [id, doc as Row | null])));
      this.#asked.set(question, rows);
    }
    return rows;
  }

  async #see(table: string, id: string) {
    const mine = this.#dirty.get(id);
    if (mine) return mine.doc;
    const changed = await this.#ask(table, { id });
    return changed.has(id) ? changed.get(id)! : ((await this.raw.db.get(table, id as never)) as Row | null);
  }

  #put(table: string, id: string, base: Row | null, doc: Row | null) {
    const first = this.#dirty.get(id);
    this.#dirty.set(id, { table, id, base: first ? first.base : base, doc });
    return id;
  }

  /**
   * Insert a row for real, read it back and delete it, all in this transaction. Nobody else ever sees it, and what is
   * left is a row Convex itself has checked against the schema, with an id of the right kind for `v.id()`.
   */
  async #rehearse(table: string, fields: Fields) {
    const id = await this.raw.db.insert(table, fields as never);
    const row = (await this.raw.db.get(table, id)) as Row;
    await this.raw.db.delete(table, id);
    return row;
  }

  async #change(table: string, id: string, next: (row: Row) => Fields) {
    const row = await this.#see(table, id);
    if (!row) throw new Error(`Update on nonexistent document ID ${id}`);
    const { _id, _creationTime } = row;
    const checked = await this.#rehearse(table, next(row));
    this.#put(table, id, row, { ...checked, _id, _creationTime });
  }

  get(table: string, id: string) {
    return this.#inOrder(async () => copy(await this.#see(table, id)));
  }
  insert(table: string, fields: Fields) {
    return this.#inOrder(async () => {
      const row = await this.#rehearse(table, fields);
      return this.#put(table, row._id, null, row);
    });
  }
  patch(table: string, id: string, fields: Fields) {
    return this.#inOrder(() => this.#change(table, id, (row) => ({ ...fieldsOf(row), ...withoutSystem(fields) })));
  }
  replace(table: string, id: string, fields: Fields) {
    return this.#inOrder(() => this.#change(table, id, () => withoutSystem(fields)));
  }
  remove(table: string, id: string) {
    return this.#inOrder(async () => {
      const row = await this.#see(table, id);
      if (!row) throw new Error(`Delete on nonexistent document ID ${id}`);
      this.#put(table, id, row, null);
    });
  }
  /** The row keeps its id: both worlds got it from the same real table. */
  adopt(table: string, row: Row) {
    return this.#inOrder(async () => this.#put(table, row._id, null, row));
  }

  flush() {
    return this.#inOrder(async () => {
      for (const rows of chunks([...this.#dirty.values()])) {
        await this.raw.runMutation(this.env.component.rows.write, { world: this.id, rows });
      }
      this.#dirty.clear();
      this.forget();
    });
  }
  forget() {
    this.#asked.clear();
  }
}

const withoutSystem = (fields: Fields) => fieldsOf(fields as Row);
