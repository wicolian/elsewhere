import type { GenericDocument } from "convex/server";
import { differences, type OwnRow } from "./three-way.js";
import type { AnyCtx } from "./session.js";
import type { Env } from "./timeline.js";
import type { Change, Diff } from "./types.js";

/** Everything a world changed and everything it is holding. */
export async function diff(ctx: AnyCtx, { component }: Env, world: string): Promise<Diff> {
  const [rows, held] = await Promise.all([
    ctx.runQuery(component.rows.own, { world }),
    ctx.runQuery(component.held.list, { world }),
  ]);
  const changes: Change[] = [];
  const counts = { added: 0, changed: 0, removed: 0, held: held.length };
  for (const { table, id, doc, base, madeAt } of rows.flat() as OwnRow[]) {
    const fields: Change["fields"] = {};
    for (const [field, from, to] of differences(base, doc))
      fields[field] = { from: from ?? null, to: to ?? null };
    const op = !base ? "added" : !doc ? "removed" : "changed";
    if (op === "changed" && Object.keys(fields).length === 0) continue; // changed and changed back
    counts[op]++;
    changes.push({
      table,
      id: id as Change["id"],
      op,
      fields,
      doc: (doc ?? base) as GenericDocument,
      madeAt,
    });
  }
  const effects = held.map(({ id, kind, label, payload, at, madeAt }) => ({
    id,
    kind,
    label,
    payload,
    at,
    madeAt,
  }));
  return { changes, effects, counts };
}
