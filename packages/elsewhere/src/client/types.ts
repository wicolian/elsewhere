import type { DocumentByName, GenericDataModel, TableNamesInDataModel } from "convex/server";
import type { GenericId, Value } from "convex/values";

export type WorldId = string;

export type WorldInfo = {
  id: WorldId;
  name: string;
  kind: "decision" | "dream";
  parent: WorldId | null;
  state: "open" | "merged" | "discarded";
  openedAt: number;
  /** It shows what it was opened from as that was at this moment: when it opened, or its last refresh. */
  asOf: number;
  /** When it is discarded if nobody refreshes it. `Infinity` is never. */
  expiresAt: number;
  clock: number;
  meta: Value;
  /** A merge also asks about what the world only looked at, if that has changed. */
  checkReads?: boolean;
};

/** One row a world added, changed or removed. Check `table`, and TypeScript knows the fields of `doc`. */
export type Change<DataModel extends GenericDataModel = GenericDataModel> = {
  [Table in TableNamesInDataModel<DataModel>]: {
    table: Table;
    id: GenericId<Table>;
    op: "added" | "changed" | "removed";
    fields: ChangedFields<DocumentByName<DataModel, Table>>;
    /** The row as the world has it, or as it was before the world removed it. */
    doc: DocumentByName<DataModel, Table>;
    /** The real time the world first touched the row. */
    madeAt: number;
  };
}[TableNamesInDataModel<DataModel>];

/** Only the fields that differ. A field that was or is missing shows as null. */
type ChangedFields<Doc> =
  string extends FieldOf<Doc>
    ? Record<string, FromTo<Value>> // no schema given, so any field
    : { [Field in Exclude<FieldOf<Doc>, "_id" | "_creationTime">]?: FromTo<ValueOf<Doc, Field>> };
type FromTo<T> = { from: T | null; to: T | null };
// A table can be a union of shapes. These two look into each of them.
type FieldOf<Doc> = Doc extends unknown ? keyof Doc : never;
type ValueOf<Doc, Field> = Doc extends unknown
  ? Field extends keyof Doc
    ? Exclude<Doc[Field], undefined>
    : never
  : never;

/** `table/id/field`, `table/id/field.part` inside an object, or `table/id` when the whole row is in question. */
export type ClashKey = string;
/** Whose value it will be. `both` is for a number, and adds up what either side did to it: from 10 to 9 twice is 8. */
export type Choice = "reality" | "world" | "both";
/** The answer to each clash by its key, or a function that gives them. No answer leaves it a clash. */
export type Settle = Record<ClashKey, Choice> | ((clash: Clash) => Choice | undefined);

export type Clash = {
  key: ClashKey;
  table: string;
  id: string;
  /** With a dot where it is only a part of an object: `prices.tea`. */
  field: string | null;
  base: Value;
  reality: Value;
  world: Value;
  /**
   * `already-ran`: the world cancelled a real job, and it has run since. `answered-differently`: another component gave
   * the world an answer that it would not give any more. Only the merge can find that out, and `preview` cannot.
   * `read-changed`: a function looked at this row in the world, and it is different now. Any answer lets it pass.
   */
  why:
    | "both-changed"
    | "removed-in-reality"
    | "removed-in-world"
    | "already-ran"
    | "answered-differently"
    | "read-changed";
};
/** What a person was shown of a clash. */
export type Seen = Pick<Clash, "key" | "reality" | "world">;

export type HeldEffect = {
  id: string;
  kind: string;
  label: string;
  payload: Value;
  /** When it is due, on the world's clock. */
  at: number;
  /** The real time the world made it. */
  madeAt: number;
};

/** Both lists are oldest first. */
export type Diff<DataModel extends GenericDataModel = GenericDataModel> = {
  changes: Change<DataModel>[];
  effects: HeldEffect[];
  counts: { added: number; changed: number; removed: number; held: number };
};

export type MergeResult =
  | {
      ok: true;
      added: number;
      changed: number;
      removed: number;
      /** Effects and jobs that went out. */
      sent: number;
      /** The id each new row and job had in the world, and the one it has now. */
      ids: Record<string, string>;
    }
  | { ok: false; clashes: Clash[] };
