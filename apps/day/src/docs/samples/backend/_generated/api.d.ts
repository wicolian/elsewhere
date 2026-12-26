// What `npx convex dev` would write for the sample app next to this folder. It only has to be here for the types.
import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import type * as agent from "../agent.js";
import type * as door from "../door.js";
import type * as http from "../http.js";
import type * as orders from "../orders.js";
import type * as plans from "../plans.js";
import type * as reference from "../reference.js";
import type * as settle from "../settle.js";
import type * as shop from "../shop.js";

declare const fullApi: ApiFromModules<{
  agent: typeof agent;
  door: typeof door;
  http: typeof http;
  orders: typeof orders;
  plans: typeof plans;
  reference: typeof reference;
  settle: typeof settle;
  shop: typeof shop;
}>;
export declare const api: FilterApi<typeof fullApi, FunctionReference<any, "public">>;
export declare const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">>;
export declare const components: {
  elsewhere: import("convex-elsewhere/_generated/component.js").ComponentApi<"elsewhere">;
};
