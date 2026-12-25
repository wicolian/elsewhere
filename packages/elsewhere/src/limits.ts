import type { GenericQueryCtx } from "convex/server";

/** Has this transaction used half of anything Convex lets it use? In an action there is no transaction to fill. */
export async function halfFull({ meta }: { meta: object }): Promise<boolean> {
  if (!("getTransactionMetrics" in meta)) return false;
  const metrics = await (meta as GenericQueryCtx<any>["meta"]).getTransactionMetrics();
  return Object.values(metrics).some(({ used, remaining }) => used > remaining);
}
