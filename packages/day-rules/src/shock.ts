import type { Day, Shock } from "./types.ts";

/**
 * Fold a shock into the day. A shock told late starts late: nothing it brings begins in the past.
 * What somebody else moved has their time now, so you can't move it back.
 */
export function applyShock(day: Day, shock: Shock): Day {
  const starts = [...shock.add, ...shock.move].map((t) => t.start);
  const late = starts.length ? Math.max(0, day.minute - Math.min(...starts)) : 0;
  const shift = <T extends { start: number; end: number }>(t: T): T =>
    late ? { ...t, start: t.start + late, end: Math.max(t.end, t.start + late + Math.min(t.end - t.start, 30)) } : t;

  const moves = new Map(shock.move.map((m) => [m.thing, shift(m)]));
  const stuck = new Map(shock.stuck.map((s) => [s.thing, s.why]));
  return {
    ...day,
    travel: shock.travel ?? day.travel,
    wrong: shock.says,
    blocks: [...day.blocks, ...shock.blocks.map((b) => (late ? { ...b, from: b.from + late, until: Math.max(b.until, b.from + late) } : b))],
    things: [
      ...day.things.map((t) => {
        const to = moves.get(t.key), why = stuck.get(t.key);
        if (!to && why === undefined) return t;
        return { ...t, ...(to ? { start: to.start, end: to.end, firm: [...new Set([...t.firm, "time" as const])] } : {}), ...(why === undefined ? {} : { stuck: why }) };
      }),
      ...shock.add.map(shift),
    ],
  };
}
