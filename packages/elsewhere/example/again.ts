/**
 * What `checkReads` promises: a merge without clashes leaves what the world's functions would have left, had they all
 * run at that moment instead. So here they do run again, in a world opened just before the merge, and both must agree.
 */
import type { FunctionArgs } from "convex/server";
import { api } from "./convex/_generated/api.js";
import { dice, type Client, type Item } from "./check.ts";

const EVERYTHING = {
  index: "by_creation_time",
  bounds: [],
  order: "asc",
  below: null,
  get: { take: 100 },
} as const;

export async function again(client: Client, { seed, rounds }: { seed: number; rounds: number }) {
  const { below, pick, maybe, item, plan } = dice(seed);
  const rows = async (world?: string): Promise<Item[]> =>
    (await client.query(api.lab.read, { ...EVERYTHING, bounds: [], world })).page;
  const seen = { merged: 0, asked: 0 };

  while ((await rows()).length < 12)
    await client.mutation(api.lab.write, { writes: [{ op: "insert", item: item() }] });

  for (let round = 0; round < rounds; round++) {
    const world = await client.mutation(api.worlds.open, { name: `again ${round}`, checkReads: true });
    const ids = (await rows()).map(({ _id }) => _id);
    const decisions: Omit<FunctionArgs<typeof api.lab.decide>, "world">[] = [];
    const get = () =>
      maybe(0.3)
        ? { page: 1 + below(4), cursor: null, endCursor: null }
        : { take: maybe(0.3) ? 100 : below(4) };

    for (let step = 1 + below(4); step > 0; step--) {
      if (maybe(0.6)) {
        const decision = { seen: { ...plan(), get: get() }, id: pick(ids), into: pick(ids) };
        await client.mutation(api.lab.decide, { ...decision, world });
        decisions.push(decision);
      } else if (maybe(0.2)) await client.mutation(api.worlds.refresh, { id: world });
      else {
        const id = pick((await rows()).map(({ _id }) => _id));
        const write = pick([
          { op: "insert", item: item() },
          { op: "replace", id, item: item() },
          { op: "patch", id, a: below(4) },
          { op: "delete", id },
        ] as const);
        await client.mutation(api.lab.write, { writes: [write] });
      }
    }

    const { clashes } = await client.query(api.worlds.preview, { id: world });
    if (clashes.length > 0) {
      seen.asked++;
      await client.mutation(api.worlds.discard, { id: world });
      continue;
    }
    const instead = await client.mutation(api.worlds.open, { name: "instead" });
    for (const decision of decisions) await client.mutation(api.lab.decide, { ...decision, world: instead });
    const want = JSON.stringify(await rows(instead));
    await client.mutation(api.worlds.discard, { id: instead });
    const result = await client.mutation(api.worlds.merge, { id: world });
    const got = JSON.stringify(await rows());
    if (!result.ok || got !== want)
      throw new Error(
        `seed ${seed}, round ${round}: ${JSON.stringify(decisions)}\ngot  ${got}\nwant ${want}`,
      );
    seen.merged++;
  }
  return seen;
}
