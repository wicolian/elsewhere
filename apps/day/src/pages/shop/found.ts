import { useQuery } from "convex-elsewhere/react";
import { useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { unasked } from "../../../convex/shop/asked";
import { finds } from "../../../convex/shop/finds";
import { visitor } from "../../live/visitor";
import { marksOf } from "./deeds";
import type { Listed } from "../../../convex/shop/counter";

/** What was done in the copy around this: what nobody asked for, and what our checks say about the rest. */
export function useFound(job: string | null) {
  const me = { visitor: visitor() };
  const rows = useQuery(api.shop.counter.view, me),
    look = useQuery(api.shop.look.look, me);
  return useMemo(() => {
    const now = Date.now();
    const extra = job && rows && look ? unasked(job, rows, look.deeds, now) : null;
    const nameOf = (no: number) => rows?.find((row) => row.no === no)?.name ?? "";
    return {
      rows,
      isKnown: !!rows && !!look,
      extra,
      // Said once is enough: what nobody asked for has a line of its own.
      finds: extra && rows ? finds(rows, extra.asked, now) : (look?.finds ?? []),
      isSame: !!look && !look.finds.length,
      nameOf,
      marks: (one: Listed) => (look ? marksOf(one, look.deeds, nameOf, extra?.extras) : []),
    };
  }, [job, rows, look]);
}
