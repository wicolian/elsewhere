import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";

/** What our own checks say about a copy. */
export type Look = NonNullable<FunctionReturnType<typeof api.shop.look.look>>;
export type Finds = Look["finds"];
