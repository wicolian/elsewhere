import type { TestConvexRoot } from "convex-test";
import type { ComponentApi } from "./component/_generated/component.js";
import schema from "./component/schema.js";
import { isOurs } from "./ours.js";

type Modules = Record<string, () => Promise<unknown>>;

// @ts-ignore Vite and Vitest fill this in, and an app need not have their types.
const modules: Modules = import.meta.glob("./component/**/*.ts");

/** Make the component known to `convex-test`, so an app's tests can use worlds. */
export function register(
  t: Pick<TestConvexRoot<any>, "registerComponent">,
  name = "elsewhere",
): ComponentApi {
  return t.registerComponent<ComponentApi>(name, schema, modules);
}

const IS_CODE = /^(?!.*(?:_generated\/|\.(?:test|spec|d|config)\.)).*\.[cm]?[jt]sx?$/;

/**
 * Every mutation in your convex folder that is not made with your own builders, as "file:name". What it writes, open
 * worlds see. `npx convex-elsewhere check` reads the text of your functions, and this looks at the functions themselves,
 * so it also finds those that a library made. Give it the same modules as `convexTest`.
 */
export async function plainMutations(modules: Modules): Promise<string[]> {
  const root = Object.keys(modules).find((path) => path.includes("_generated/")) ?? "./_generated/";
  const found: string[] = [];
  for (const [path, load] of Object.entries(modules)) {
    if (!IS_CODE.test(path)) continue;
    const file = path.slice(root.indexOf("_generated/")).replace(/\.\w+$/, "");
    for (const [name, made] of Object.entries((await load()) as Record<string, unknown>))
      if (typeof made === "function" && "isMutation" in made && !isOurs(made)) found.push(`${file}:${name}`);
  }
  return found.sort();
}

export default { register, plainMutations, schema, modules };
