import { filedBy } from "./places.js";
import { findWorld, parentOf, type AnyCtx } from "./session.js";
import { carryOver, undecided, weigh, type OwnRow } from "./three-way.js";
import { chunks, type Env } from "./timeline.js";
import type { Clash } from "./types.js";

/** Move a world's fork point to now. Its own rows are carried over first, compared with what is there at this moment. */
export async function refresh(ctx: AnyCtx, env: Env, id: string): Promise<{ clashes: Clash[] }> {
  const { component, schema } = env;
  const world = await findWorld(ctx, env, id);
  const parent = parentOf(ctx, env, world);
  const own = (await ctx.runQuery(component.rows.own, { world: id })).flat() as OwnRow[];
  const compared = await Promise.all(
    own
      .filter(({ base }) => base) // a row added here is only here, so nobody else can have changed it
      .map(async (row) => {
        const now = await parent.get(row.table, row.id);
        return {
          row,
          next: carryOver(schema, row, now),
          clashes: weigh(schema, row, now, undecided).clashes,
        };
      }),
  );
  const rows = compared
    .filter(({ row, next }) => next.base !== row.base)
    .map(({ row: { table, id, read }, next }) => ({ table, id, read, ...next }));
  for (const some of chunks(rows)) await ctx.runMutation(component.rows.rebase, { world: id, rows: some });
  await ctx.runMutation(component.worlds.refresh, { id, filedBy: filedBy(schema) });
  return { clashes: compared.flatMap(({ clashes }) => clashes) };
}
