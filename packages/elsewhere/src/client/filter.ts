import { compareValues, convexToJson, type Value } from "convex/values";
import { fieldAt, type Row } from "./values.js";

/** `q.field("a")` and friends, as something we can run on a row that is not in the database. */
class Expression {
  constructor(readonly on: (row: Row) => Value | undefined) {}
}
type Operand = Expression | Value | undefined;

const read = (operand: Operand, row: Row) => (operand instanceof Expression ? operand.on(row) : operand);

/** Convex refuses to guess whether "yes" or 1 means true. */
function isTrue(operand: Operand, row: Row): boolean {
  const value = read(operand, row);
  if (typeof value !== "boolean") throw new Error(`Cannot use ${show(value)} as a boolean in a filter.`);
  return value;
}
const show = (value: Value | undefined) =>
  value === undefined ? "a missing field" : JSON.stringify(convexToJson(value));

const compare = (holds: (order: number) => boolean) => (a: Operand, b: Operand) =>
  new Expression((row) => holds(compareValues(read(a, row), read(b, row))));

const math =
  (float: (a: number, b: number) => number, int: (a: bigint, b: bigint) => bigint) =>
  (a: Operand, b: Operand) =>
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

  add: math(
    (a, b) => a + b,
    (a, b) => a + b,
  ),
  sub: math(
    (a, b) => a - b,
    (a, b) => a - b,
  ),
  mul: math(
    (a, b) => a * b,
    (a, b) => a * b,
  ),
  div: math(
    (a, b) => a / b,
    (a, b) => a / b,
  ),
  mod: math(
    (a, b) => a % b,
    (a, b) => a % b,
  ),
  neg: (a: Operand) =>
    new Expression((row) => {
      const x = read(a, row);
      if (typeof x === "number" || typeof x === "bigint") return -x;
      throw new Error(`Cannot negate ${show(x)} in a filter.`);
    }),

  and: (...all: Operand[]) => new Expression((row) => all.every((one) => isTrue(one, row))),
  or: (...any: Operand[]) => new Expression((row) => any.some((one) => isTrue(one, row))),
  not: (a: Operand) => new Expression((row) => !isTrue(a, row)),
};

export type FilterPredicate = (q: typeof builder) => Operand;
export type RowTest = (row: Row) => boolean;

export function toRowTest(predicate: FilterPredicate): RowTest {
  const expression = predicate(builder);
  return (row) => isTrue(expression, row);
}
