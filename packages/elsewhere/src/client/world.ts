import { chunks, type Env, type RawCtx, type Timeline } from "./timeline.js";
import { copy, fieldsOf, type Fields, type Row } from "./values.js";

/** A world: the real tables, seen through everything that is different here. */
export class World implements Timeline {
  #tables = new Map<string, Promise<Map<string, Row | null>>>();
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

  /** The rows of a table that differ from reality. One component call per table, then remembered. */
  changed(table: string) {
    return this.#inOrder(() => this.#changed(table));
  }
  #changed(table: string) {
    let rows = this.#tables.get(table);
    if (!rows) {
      rows = this.raw
        .runQuery(this.env.component.rows.changes, { world: this.id, table })
        .then((found) => new Map(found.map(({ id, doc }) => [id, doc as Row | null])));
      this.#tables.set(table, rows);
    }
    return rows;
  }

  async #see(table: string, id: string) {
    const changed = await this.#changed(table);
    return changed.has(id) ? changed.get(id)! : ((await this.raw.db.get(table, id as never)) as Row | null);
  }

  async #put(table: string, id: string, base: Row | null, doc: Row | null) {
    (await this.#changed(table)).set(id, doc);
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
    await this.#put(table, id, row, { ...checked, _id, _creationTime });
  }

  get(table: string, id: string) {
    return this.#inOrder(async () => copy(await this.#see(table, id)));
  }
  insert(table: string, fields: Fields) {
    return this.#inOrder(async () => {
      const row = await this.#rehearse(table, fields);
      return await this.#put(table, row._id, null, row);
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
      await this.#put(table, id, row, null);
    });
  }
  /** The row keeps its id: both worlds got it from the same real table. */
  adopt(table: string, row: Row) {
    return this.#inOrder(() => this.#put(table, row._id, null, row));
  }

  async flush() {
    await this.#line;
    const rows = [...this.#dirty.values()];
    this.#dirty.clear();
    for (const some of chunks(rows)) {
      await this.raw.runMutation(this.env.component.rows.write, { world: this.id, rows: some });
    }
  }
  forget() {
    this.#tables.clear();
  }
}

const withoutSystem = (fields: Fields) => fieldsOf(fields as Row);
