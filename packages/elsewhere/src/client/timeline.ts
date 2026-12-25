import type { GenericDatabaseReader, GenericDatabaseWriter, GenericDataModel, GenericMutationCtx } from "convex/server";
import type { ComponentApi } from "../component/_generated/component.js";
import { ElsewhereError } from "../errors.js";
import { WorldQuery } from "./query.js";
import { copy, fieldsOf, type AnySchema, type Fields, type Row } from "./values.js";

export type RawCtx = Pick<GenericMutationCtx<GenericDataModel>, "db" | "runQuery" | "runMutation">;
export type Env = { component: ComponentApi; schema: AnySchema };

/**
 * One line of history: reality, or a world. Writes are noted in memory and reach the component in one call, at the end
 * of the function or just before anything else could look (`flush`). After that nothing is assumed (`forget`).
 */
export interface Timeline {
  get(table: string, id: string): Promise<Row | null>;
  insert(table: string, fields: Fields): Promise<string>;
  patch(table: string, id: string, fields: Fields): Promise<void>;
  replace(table: string, id: string, fields: Fields): Promise<void>;
  remove(table: string, id: string): Promise<void>;
  /** Take in a row from a world that merges here. Returns the id it has from now on. */
  adopt(table: string, row: Row): Promise<string>;
  flush(): Promise<void>;
  forget(): void;
}

/** The real tables. While a world is open, keep what each row was before we touched it. */
export class Reality implements Timeline {
  readonly #db: GenericDatabaseWriter<GenericDataModel>;
  #watched?: Promise<boolean>;
  #before = new Map<string, { table: string; row: Promise<Row | null> }>();

  constructor(
    private readonly raw: RawCtx,
    private readonly env: Env,
  ) {
    this.#db = raw.db;
  }

  async get(table: string, id: string) {
    return (await this.#db.get(table, id as never)) as Row | null;
  }
  async insert(table: string, fields: Fields) {
    const id = await this.#db.insert(table, fields as never);
    await this.#remember(table, id, () => Promise.resolve(null));
    return id;
  }
  async patch(table: string, id: string, fields: Fields) {
    await this.#remember(table, id);
    await this.#db.patch(table, id as never, fields as never);
  }
  async replace(table: string, id: string, fields: Fields) {
    await this.#remember(table, id);
    await this.#db.replace(table, id as never, fields as never);
  }
  async remove(table: string, id: string) {
    await this.#remember(table, id);
    await this.#db.delete(table, id as never);
  }
  adopt(table: string, row: Row) {
    return this.insert(table, fieldsOf(row));
  }

  async #remember(table: string, id: string, read = () => this.get(table, id)) {
    this.#watched ??= this.raw.runQuery(this.env.component.rows.watched, {});
    if (!(await this.#watched)) return;
    if (!this.#before.has(id)) this.#before.set(id, { table, row: read() });
    await this.#before.get(id)!.row;
  }

  async flush() {
    const kept = [...this.#before];
    this.#before.clear();
    const rows = await Promise.all(kept.map(async ([id, { table, row }]) => ({ table, id, before: await row })));
    for (const some of chunks(rows)) await this.raw.runMutation(this.env.component.rows.rememberReal, { rows: some });
  }
  forget() {
    this.#watched = undefined;
  }
}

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

function* chunks<T>(rows: T[], size = 500) {
  for (let i = 0; i < rows.length; i += size) yield rows.slice(i, i + size);
}

/** Dress a timeline up as `ctx.db`. */
export function dbOf(timeline: Timeline, raw: GenericDatabaseReader<GenericDataModel>, schema: AnySchema) {
  /** `patch(id, value)` is the older way to write `patch("table", id, value)`. The id knows its table. */
  const withTable =
    <Rest extends unknown[], T>(run: (table: string, id: string, ...rest: Rest) => Promise<T>, full: number) =>
    async (...args: unknown[]): Promise<T> => {
      if (args.length >= full && args[full - 1] !== undefined) return run(...(args as [string, string, ...Rest]));
      const id = args[0] as string;
      const table = Object.keys(schema.tables).find((name) => raw.normalizeId(name, id));
      if (table) return run(table, ...(args as [string, ...Rest]));
      // Not an id of this app. Convex has the right words for that.
      await raw.get(id as never);
      throw new ElsewhereError("UNKNOWN_TABLE", `The id ${id} is not from a table in the schema.`);
    };

  const writes = {
    insert: (table: string, fields: Fields) => timeline.insert(table, fields),
    patch: withTable((table, id, fields: Fields) => timeline.patch(table, id, fields), 3),
    replace: withTable((table, id, fields: Fields) => timeline.replace(table, id, fields), 3),
    delete: withTable((table, id) => timeline.remove(table, id), 2),
  };
  if (!(timeline instanceof World)) return { ...raw, ...writes };

  return {
    normalizeId: raw.normalizeId,
    ...("vars" in raw && { vars: raw.vars }),
    get system(): never {
      throw new ElsewhereError(
        "NOT_IN_A_WORLD",
        "System tables describe the real deployment, so a world cannot read them. Keep what you need in your own table.",
      );
    },
    get: withTable((table, id) => timeline.get(table, id), 2),
    query: (table: string) => {
      if (!schema.tables[table]) throw new ElsewhereError("UNKNOWN_TABLE", `The schema has no table "${table}".`);
      return new WorldQuery({ db: raw, schema, table, changed: () => timeline.changed(table) });
    },
    ...writes,
  };
}
