import { readerOf } from "./now.js";
import { filedBy } from "./places.js";
import { brokenReads, noteReads, readClashes, suspectsOf } from "./reads.js";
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
  // A row added here is only here, so nobody else can have changed it.
  const shared = own.filter(({ base }) => base);
  const suspects = await suspectsOf(ctx, env, world);
  const nowOf = await readerOf(ctx, world, parent, [...shared, ...suspects]);
  const compared = await Promise.all(
    shared.map(async (row) => {
      const now = await nowOf(row);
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
  const broken = await brokenReads(suspects, nowOf);
  // From now on the world shows what is there now, and that is not what it was decided on.
  await noteReads(
    ctx,
    env,
    id,
    broken.filter(({ saved }) => !saved).map(({ table, id, was }) => ({ table, id, was })),
  );
  await ctx.runMutation(component.worlds.refresh, { id, filedBy: filedBy(schema) });
  return { clashes: [...compared.flatMap(({ clashes }) => clashes), ...readClashes(schema, broken, own)] };
}
