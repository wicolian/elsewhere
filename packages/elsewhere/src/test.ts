import type { TestConvexRoot } from "convex-test";
import type { ComponentApi } from "./component/_generated/component.js";
import schema from "./component/schema.js";

// @ts-ignore Vite and Vitest fill this in, and an app need not have their types.
const modules: Record<string, () => Promise<unknown>> = import.meta.glob("./component/**/*.ts");

/** Make the component known to `convex-test`, so an app's tests can use worlds. */
export function register(
  t: Pick<TestConvexRoot<any>, "registerComponent">,
  name = "elsewhere",
): ComponentApi {
  return t.registerComponent<ComponentApi>(name, schema, modules);
}

export default { register, schema, modules };
