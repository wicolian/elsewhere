import { copy } from "../ids.js";
import { isIn, isSamePlace, type Place } from "./places.js";
import { chunks, type Env, type RawCtx, type Timeline } from "./timeline.js";
import { fieldsOf, type Fields, type Row } from "./values.js";

type Rows = ReadonlyMap<string, Row | null>;

/** So often a function can ask for rows of a table by their ids, and for so many. After that it asks for all of them. */
const ASKS = 16;
const IDS = 500;

const NOTHING: Rows = new Map();

/** A world: the real tables, seen through everything that is different here. */
export class World implements Timeline {
  /** What the component said is different, in a place or, without one, in a whole table. */
  #answers: { table: string; place?: Place; rows: Rows }[] = [];
  /** What it said about single rows, by table. Undefined is a row as it is in reality. */
  #byId = new Map<string, { asks: number; rows: Map<string, Row | null | undefined> }>();
  /** Ids that the app is about to look at. What it asks for at once is one question. */
  #wanted = new Map<string, Set<string>>();
  /** What this function wrote since. */
  #dirty = new Map<string, { table: string; id: string; doc: Row | null; base: Row | null; read: boolean }>();
  /** The rows the app looked at in this function. */
  #saw = new Set<string>();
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
      const rows = new Map(await this.#ask(table, place));
      for (const [id, row] of this.#dirty) if (row.table === table) rows.set(id, row.doc);
      return rows;
    });
  }

  /** One component call for each place or table, then remembered. */
  async #ask(table: string, place?: Place): Promise<Rows> {
    const known = this.#answers.find(
      (one) => one.table === table && (!one.place || (place && isSamePlace(one.place, place))),
    );
    if (known) return known.rows;
    const rows = await this.#changes(table, place);
    this.#answers.push({ table, place, rows });
    return rows;
  }
  async #changes(table: string, only?: Place | { ids: string[] }): Promise<Rows> {
    const found = await this.raw.runQuery(this.env.component.rows.changes, { world: this.id, table, only });
    return new Map(found.flat().map(({ id, doc }) => [id, doc]));
  }

  async #see(table: string, id: string): Promise<Row | null> {
    const mine = this.#dirty.get(id);
    if (mine) return mine.doc;
    let real: Promise<Row | null> | undefined;
    const through = async (changed: Rows) =>
      changed.has(id)
        ? changed.get(id)!
        : await (real ??= this.raw.db.get(table, id as never) as Promise<Row | null>);

    // What was said about a place is right for the rows that are in it, and only for those.
    for (const { place, rows } of this.#answers.filter((one) => one.table === table)) {
      const row = await through(rows);
      if (!place || (row && isIn(place, row))) return row;
    }
    const asked = this.#byId.get(table) ?? { asks: 0, rows: new Map<string, Row | null | undefined>() };
    this.#byId.set(table, asked);
    if (!asked.rows.has(id)) {
      const ids = [...new Set(this.#wanted.get(table)).add(id)].filter((one) => !asked.rows.has(one));
      this.#wanted.delete(table);
      if (++asked.asks > ASKS || asked.rows.size + ids.length > IDS)
        return await through(await this.#ask(table));
      const changed = await this.#changes(table, { ids });
      for (const one of ids) asked.rows.set(one, changed.get(one));
    }
    const row = asked.rows.get(id);
    return row === undefined ? await through(NOTHING) : row;
  }

  #put(table: string, id: string, base: Row | null, doc: Row | null) {
    const first = this.#dirty.get(id);
    const read = this.#saw.has(id) || (first?.read ?? false);
    this.#dirty.set(id, { table, id, base: first ? first.base : base, doc, read });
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
    const wanted = this.#wanted.get(table) ?? new Set();
    this.#wanted.set(table, wanted.add(id));
    return this.#inOrder(async () => copy(await this.#see(table, id)));
  }
  insert(table: string, fields: Fields) {
    return this.#inOrder(async () => {
      const row = await this.#rehearse(table, fields);
      return this.#put(table, row._id, null, row);
    });
  }
  patch(table: string, id: string, fields: Fields) {
    return this.#inOrder(() =>
      this.#change(table, id, (row) => ({ ...fieldsOf(row), ...withoutSystem(fields) })),
    );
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
  saw(id: string) {
    this.#saw.add(id);
  }
  knows() {} // it asks about many rows at once anyway

  flush() {
    return this.#inOrder(async () => {
      for (const rows of chunks([...this.#dirty.values()])) {
        await this.raw.runMutation(this.env.component.rows.write, { world: this.id, rows });
      }
      this.#dirty.clear();
      this.#forget();
    });
  }
  forget() {
    void this.#inOrder(async () => this.#forget());
  }
  #forget() {
    this.#answers = [];
    this.#byId.clear();
  }
}

const withoutSystem = (fields: Fields) => fieldsOf(fields as Row);
