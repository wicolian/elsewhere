import type { GenericDatabaseReader, GenericDataModel } from "convex/server";
import { notHere } from "../errors.js";
import { WorldQuery } from "./query.js";
import type { AnyCtx } from "./session.js";
import type { Env } from "./timeline.js";
import type { Row } from "./values.js";

const JOBS = "_scheduled_functions";
type Known = Awaited<ReturnType<typeof known>>[number];

/** What the world knows about jobs and deleted files, or about one of them. */
const known = (raw: AnyCtx, { component }: Env, world: string, ticket?: string) =>
  raw.runQuery(component.held.known, { world, ticket });

/**
 * `ctx.db.system` in a world: the files and jobs there are right now, with what the world itself did to them. A file it
 * deleted is gone, a job it cancelled is cancelled, and one it scheduled waits for the world's clock.
 */
export function systemOf(raw: AnyCtx, env: Env, world: string): object {
  const system = raw.db.system as unknown as GenericDatabaseReader<GenericDataModel>;
  return {
    normalizeId: system.normalizeId,
    get: async (...args: [table: string, id: string] | [id: string]) => {
      const row = (await system.get(...(args as [string, never]))) as Row | null;
      const [mine] = await known(raw, env, world, args.at(-1));
      return mine ? asKnown(mine, row) : row;
    },
    query: (table: string) => {
      if (table === JOBS && !env.allow.jobs) {
        throw notHere(
          "The list of jobs also has everybody else's, as they are now and not as they were when this world opened",
          "Get a job by its id, or say that this is fine: createElsewhere(components.elsewhere, schema, { allow: { jobs: true } }).",
        );
      }
      const changed = async () => {
        const mine = (await known(raw, env, world)).filter((one) => isJob(one) === (table === JOBS));
        const rows = mine.map(async (one) => {
          const row = (await system.get(table, one.ticket as never)) as Row | null;
          return [one.ticket!, asKnown(one, row)] as const;
        });
        return new Map(await Promise.all(rows));
      };
      return new WorldQuery({ db: system, schema: env.schema, table, changed, saw: () => {} });
    },
  };
}

const isJob = ({ run, kind }: Known) => run !== null || kind !== "file";

/** A row of a system table as the world has it. */
function asKnown(mine: Known, row: Row | null): Row | null {
  if (!isJob(mine)) return null;
  const { ticket, run, name, payload, at, madeAt, ended } = mine;
  if (run === null) return row && { ...row, state: { kind: "canceled" } };
  return {
    _id: ticket!,
    _creationTime: row?._creationTime ?? madeAt,
    name: name ?? row?.name,
    args: [payload],
    scheduledTime: at,
    state: ended ?? { kind: "pending" },
    ...(ended && ended.kind !== "canceled" && { completedTime: at }),
  };
}
