import type { GenericValidator } from "convex/values";
import type { AnySchema } from "./values.js";

/** A validator, looked at from outside. The kinds without parts are all the same to us. */
type Shape =
  | { kind: "union"; members: Shape[] }
  | { kind: "object"; fields: Record<string, Shape> }
  | { kind: "record"; value: Shape }
  | { kind: "any" }
  | { kind: "other" };

const each = (shape: Shape): Shape[] => (shape.kind === "union" ? shape.members.flatMap(each) : [shape]);

/**
 * Can the parts of the object at this path change on their own? Not where the schema knows several shapes for it: half
 * of one and half of another may be neither.
 */
export function hasParts(schema: AnySchema, table: string, path: string[]): boolean {
  const whole = (schema.tables[table]?.validator as GenericValidator | undefined) ?? { kind: "any" };
  const shapes = path.reduce<Shape[]>(
    (shapes, step) => shapes.flatMap((shape) => inside(shape, step)),
    each(whole as Shape),
  );
  return shapes.filter(({ kind }) => kind === "object" || kind === "record" || kind === "any").length === 1;
}

function inside(shape: Shape, step: string): Shape[] {
  if (shape.kind === "object") return shape.fields[step] ? each(shape.fields[step]) : [];
  if (shape.kind === "record") return each(shape.value);
  return shape.kind === "any" ? [shape] : [];
}
