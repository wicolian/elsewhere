import type { Value } from "convex/values";
import { compareValues } from "convex/values";
import { fieldAt, type Row } from "./values.js";

/** `q.field("a")` and friends, as something we can run on a row that is not in the database. */
class Expression {
  constructor(readonly on: (row: Row) => Value | undefined) {}
}
type Operand = Expression | Value | undefined;
type Number = number | bigint;

const read = (operand: Operand, row: Row) => (operand instanceof Expression ? operand.on(row) : operand);

const compare = (holds: (order: number) => boolean) => (a: Operand, b: Operand) =>
  new Expression((row) => holds(compareValues(read(a, row), read(b, row))));

const math = (float: (a: number, b: number) => number, int: (a: bigint, b: bigint) => bigint) => (a: Operand, b: Operand) =>
  new Expression((row) => {
    const [x, y] = [read(a, row), read(b, row)];
    if (typeof x === "number" && typeof y === "number") return float(x, y);
    if (typeof x === "bigint" && typeof y === "bigint") return int(x, y);
    throw new Error("A filter can only do arithmetic on two numbers of the same type.");
  });

/** The same operators as Convex's own `FilterBuilder`. */
const builder = {
  field: (path: string) => new Expression((row) => fieldAt(row, path)),

  eq: compare((order) => order === 0),
  neq: compare((order) => order !== 0),
  lt: compare((order) => order < 0),
  lte: compare((order) => order <= 0),
  gt: compare((order) => order > 0),
  gte: compare((order) => order >= 0),

  add: math((a, b) => a + b, (a, b) => a + b),
  sub: math((a, b) => a - b, (a, b) => a - b),
  mul: math((a, b) => a * b, (a, b) => a * b),
  div: math((a, b) => a / b, (a, b) => a / b),
  mod: math((a, b) => a % b, (a, b) => a % b),
  neg: (a: Operand) => new Expression((row) => -(read(a, row) as Number)),

  and: (...all: Operand[]) => new Expression((row) => all.every((one) => read(one, row) === true)),
  or: (...any: Operand[]) => new Expression((row) => any.some((one) => read(one, row) === true)),
  not: (a: Operand) => new Expression((row) => read(a, row) !== true),
};

export type FilterPredicate = (q: typeof builder) => Operand;
export type RowTest = (row: Row) => boolean;

export function toRowTest(predicate: FilterPredicate): RowTest {
  const expression = predicate(builder);
  return (row) => read(expression, row) === true;
}
