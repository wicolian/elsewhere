import type { GenericDatabaseWriter, GenericDataModel } from "convex/server";
import { placesOf } from "./places.js";
import { chunks, type Env, type RawCtx, type Timeline } from "./timeline.js";
import { fieldsOf, type Fields, type Row } from "./values.js";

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
    const rows = await Promise.all(
      kept.map(async ([id, { table, row }]) => {
        const [before, now] = [await row, await this.get(table, id)];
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
