import { v, type PropertyValidators, type Validator } from "convex/values";
import { onScreen, type OnScreen } from "../closed.js";
import { calledFrom, type CalledFrom } from "../signed.js";

// Every wrapped function takes one more argument than it says, `world`. This file adds it and reads it.

type AnyValidator = Validator<any, "required", any>;
export type ArgsValidator = PropertyValidators | AnyValidator;
/** Only a query can be asked by a screen, and only from inside a world does a function call another with `calledFrom`. */
export type WorldArgument = string | OnScreen | CalledFrom | undefined;

const isValidator = (args: ArgsValidator): args is AnyValidator =>
  (args as { isConvexValidator?: unknown }).isConvexValidator === true;

/** A function with its own `world` argument is about worlds. It runs in reality and gets the id like any other value. */
export function declaresWorld(args: ArgsValidator | undefined): boolean {
  if (!args) return false;
  if (!isValidator(args)) return "world" in args;
  if (args.kind === "union") return args.members.some((one: AnyValidator) => declaresWorld(one));
  return args.kind === "object" && "world" in args.fields;
}

export function withWorld(args: ArgsValidator, kind: "query" | "mutation" | "action"): ArgsValidator {
  const [plain, called] = [v.string(), calledFrom];
  const world = v.optional(kind === "query" ? v.union(plain, called, onScreen) : v.union(plain, called));
  if (!isValidator(args)) return { ...args, world };
  if (args.kind === "object") return v.object({ ...args.fields, world });
  if (args.kind === "union")
    return v.union(...args.members.map((one: AnyValidator) => withWorld(one, kind) as AnyValidator));
  return args; // v.any() already lets it through
}
