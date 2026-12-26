import type { PropertyValidators, Validator, Value } from "convex/values";

// Convex has validators and MCP has JSON Schema. This file says the first in the words of the second, and reads the
// arguments of an agent by them.

type AnyValidator = Validator<any, "required" | "optional", any>;
export type Schema = Record<string, unknown>;

/** What a tool takes, as MCP wants to hear it. `about` says what an argument means, for those whose name does not. */
export function schemaOf(args: PropertyValidators, about: Record<string, string> = {}): Schema {
  const fields = Object.entries(args);
  const required = fields.filter(([, one]) => one.isOptional === "required").map(([name]) => name);
  return {
    type: "object",
    ...(fields.length && {
      properties: Object.fromEntries(
        fields.map(([name, one]) => [
          name,
          { ...shapeOf(one), ...(Object.hasOwn(about, name) && { description: about[name] }) },
        ]),
      ),
    }),
    ...(required.length && { required }),
    additionalProperties: false,
  };
}

function shapeOf(one: AnyValidator): Schema {
  switch (one.kind) {
    case "id":
      return { type: "string", description: `The _id of a row in ${one.tableName}` };
    case "string":
    case "boolean":
    case "null":
      return { type: one.kind };
    case "float64":
      return { type: "number" };
    case "int64":
      return { type: "integer" };
    case "any":
      return {};
    case "literal":
      return { const: plain(one.value) };
    case "union": {
      const members: AnyValidator[] = one.members;
      return members.every(({ kind }) => kind === "literal")
        ? { enum: members.map((one) => plain((one as { value?: unknown }).value)) }
        : { anyOf: members.map(shapeOf) };
    }
    case "array":
      return { type: "array", items: shapeOf(one.element) };
    case "record":
      return { type: "object", additionalProperties: shapeOf(one.value) };
    case "object":
      return schemaOf(one.fields);
    default:
      throw new Error("An agent speaks JSON, so a tool cannot take v.bytes().");
  }
}

/** Says what is wrong with an argument, so that an agent can put it right. */
export class Misfit extends Error {}

/** The arguments of an agent as the app expects them. Nothing the tool did not ask for gets through. */
export function read(args: PropertyValidators, given: unknown, at = ""): Record<string, Value> {
  if (typeof given !== "object" || given === null || Array.isArray(given))
    throw new Misfit(`${at ? `\`${at}\`` : "The arguments"} must be an object, and not ${told(given)}.`);
  const names = Object.keys(args);
  for (const name of Object.keys(given))
    if (!Object.hasOwn(args, name))
      throw new Misfit(
        `There is no \`${at && `${at}.`}${name}\` here. ${names.length ? `It takes ${names.join(", ")}.` : "It takes nothing."}`,
      );
  const taken: [string, Value][] = [];
  for (const [name, one] of Object.entries(args)) {
    const path = at ? `${at}.${name}` : name;
    const value = Object.hasOwn(given, name) ? (given as Record<string, unknown>)[name] : undefined;
    if (value !== undefined) taken.push([name, take(one, value, path)]);
    else if (one.isOptional === "required") throw new Misfit(`\`${path}\` is missing.`);
  }
  return Object.fromEntries(taken);
}

function take(one: AnyValidator, value: unknown, at: string): Value {
  const wants = (what: string) => new Misfit(`\`${at}\` must be ${what}, and not ${told(value)}.`);
  switch (one.kind) {
    case "id":
    case "string":
      if (typeof value !== "string") throw wants("a text");
      return value;
    case "float64":
      if (typeof value !== "number") throw wants("a number");
      return value;
    case "int64":
      if (!Number.isSafeInteger(value)) throw wants("a whole number");
      return BigInt(value as number);
    case "boolean":
      if (typeof value !== "boolean") throw wants("true or false");
      return value;
    case "null":
      if (value !== null) throw wants("null");
      return null;
    case "literal":
      if (value !== plain(one.value)) throw wants(JSON.stringify(plain(one.value)));
      return one.value;
    case "union": {
      const members: AnyValidator[] = one.members;
      const problems: string[] = [];
      for (const member of members) {
        try {
          return take(member, value, at);
        } catch (error) {
          if (!(error instanceof Misfit)) throw error;
          problems.push(error.message);
        }
      }
      const words = members.map((one) => JSON.stringify(plain((one as { value?: unknown }).value)));
      if (members.every(({ kind }) => kind === "literal")) throw wants(`one of ${words.join(", ")}`);
      throw new Misfit(`\`${at}\` fits none of its shapes. ${problems.join(" ")}`);
    }
    case "array":
      if (!Array.isArray(value)) throw wants("a list");
      return value.map((inner, i) => take(one.element, inner, `${at}[${i}]`));
    case "record": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) throw wants("an object");
      const entries = Object.entries(value).map(([key, inner]) => [
        take(one.key, key, `${at}, the key ${key}`) as string,
        take(one.value, inner, `${at}.${key}`),
      ]);
      return Object.fromEntries(entries);
    }
    case "object":
      return read(one.fields, value, at);
    default:
      return value as Value;
  }
}

const told = (value: unknown) => {
  const text = JSON.stringify(value) ?? "nothing";
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
};
const plain = (value: unknown) => (typeof value === "bigint" ? Number(value) : value);

/** Whatever a function returned, as words. A text stays as it is. */
export const asText = (value: unknown): string =>
  typeof value === "string"
    ? value
    : JSON.stringify(value ?? null, (_, inner: unknown) =>
        typeof inner === "bigint"
          ? String(inner)
          : inner instanceof ArrayBuffer
            ? `${inner.byteLength} bytes`
            : inner,
      );
