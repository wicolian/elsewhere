import type { GenericDatabaseWriter, GenericDataModel } from "convex/server";
import { placesOf } from "./places.js";
import { chunks, type Env, type RawCtx, type Timeline } from "./timeline.js";
import { fieldsOf, type Fields, type Row } from "./values.js";

/** What a write makes of a row. */
type Change = (row: Fields | null) => Fields | null;

/** The real tables. While a world is open, keep what each row was before we touched it. */
export class Reality implements Timeline {
  readonly #db: GenericDatabaseWriter<GenericDataModel>;
  #watched?: Promise<boolean>;
  #known = new Map<string, Row | null>();
  #changed = new Map<string, { table: string; before: Promise<Row | null>; changes: Change[] }>();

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
    await this.#remember(table, id, () => fields, Promise.resolve(null));
    return id;
  }
  async patch(table: string, id: string, fields: Fields) {
    await this.#remember(table, id, (row) => ({ ...row, ...fields }));
    await this.#db.patch(table, id as never, fields as never);
  }
  async replace(table: string, id: string, fields: Fields) {
    await this.#remember(table, id, () => fields);
    await this.#db.replace(table, id as never, fields as never);
  }
  async remove(table: string, id: string) {
    await this.#remember(table, id, () => null);
    await this.#db.delete(table, id as never);
  }
  adopt(table: string, row: Row) {
    return this.insert(table, fieldsOf(row));
  }
  saw() {}
  knows(id: string, row: Row | null) {
    this.#known.set(id, row);
  }

  async #before(table: string, id: string) {
    const known = this.#known.get(id);
    return known === undefined ? await this.get(table, id) : known;
  }
  async #remember(table: string, id: string, change: Change, was?: Promise<null>) {
    this.#watched ??= this.raw.runQuery(this.env.component.rows.watched, {});
    if (!(await this.#watched)) return;
    let row = this.#changed.get(id);
    if (!row) this.#changed.set(id, (row = { table, before: was ?? this.#before(table, id), changes: [] }));
    row.changes.push(change);
    await row.before;
  }

  /** Reading a row costs the app some of what Convex lets it read, so what it is now we work out ourselves. */
  async flush() {
    const changed = [...this.#changed];
    this.#changed.clear();
    const rows = await Promise.all(
      changed.map(async ([id, { table, before: reading, changes }]) => {
        const before = await reading;
        const now = changes.reduce<Fields | null>((row, change) => change(row), before);
        const places = [before, now].flatMap((row) => (row ? placesOf(this.env.schema, table, row) : []));
        return { table, id, before, places };
      }),
    );
    for (const some of chunks(rows))
      await this.raw.runMutation(this.env.component.rows.rememberReal, { rows: some });
  }
  forget() {
    this.#watched = undefined;
  }
}
