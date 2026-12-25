import type { Day, Thing } from "./types.ts";

// A split thing keeps its key and its second part gets a new one: care, care~2, care~3.

export const originOf = (key: string): string => {
  const cut = key.indexOf("~");
  return cut < 0 ? key : key.slice(0, cut);
};

export function newPartKey(day: Day, key: string): string {
  const taken = new Set(day.things.map((t) => t.key));
  for (let n = 2; ; n++) if (!taken.has(`${originOf(key)}~${n}`)) return `${originOf(key)}~${n}`;
}

/** The thing in `before` that this one is, or was cut from. A thing that was split twice has parts that look alike, so ask the clock. */
export function cameFrom(before: Day, thing: Thing): Thing | undefined {
  const family = before.things.filter((t) => originOf(t.key) === originOf(thing.key));
  return (
    family.find((t) => t.key === thing.key) ??
    family.find((t) => t.start <= thing.start && t.end >= thing.end) ??
    family[0]
  );
}
