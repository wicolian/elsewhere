// The engine's rules in miniature, for the page that explains them. The real ones live in packages/elsewhere.
export type Row = { id: string; dish: string; isle: string; minutes: number };
export type Written = Record<
  string,
  { minutes: number; /** what reality said when the copy first wrote it */ base: number }
>;
export type Ledger = { reality: Row[]; written: Written; merges: number };

export const START: Ledger = {
  reality: [
    { id: "o1", dish: "Crab pepper fry", isle: "Kilnhill", minutes: 26 },
    { id: "o2", dish: "Egg hopper", isle: "Saltgate", minutes: 24 },
    { id: "o3", dish: "Clam toast", isle: "Kilnhill", minutes: 26 },
    { id: "o4", dish: "Smoked duck rice", isle: "Reedside", minutes: 24 },
    { id: "o5", dish: "Pumpkin borani", isle: "Moonpier", minutes: 28 },
    { id: "o6", dish: "Cabbage pancake", isle: "Kilnhill", minutes: 26 },
  ],
  written: {},
  merges: 0,
};

/** What the copy reads: its own rows where it has any, and reality for all the rest. */
export const inCopy = (ledger: Ledger): (Row & { own: boolean })[] =>
  ledger.reality.map((row) => ({
    ...row,
    minutes: ledger.written[row.id]?.minutes ?? row.minutes,
    own: row.id in ledger.written,
  }));

export function write(ledger: Ledger, id: string, by: number): Ledger {
  const row = ledger.reality.find((r) => r.id === id)!,
    before = ledger.written[id];
  const minutes = Math.max(5, (before?.minutes ?? row.minutes) + by),
    base = before?.base ?? row.minutes;
  if (minutes === base && base === row.minutes) {
    const { [id]: _, ...written } = ledger.written;
    return { ...ledger, written };
  }
  return { ...ledger, written: { ...ledger.written, [id]: { minutes, base } } };
}

export const move = (ledger: Ledger, id: string, by: number): Ledger => ({
  ...ledger,
  reality: ledger.reality.map((row) =>
    row.id === id ? { ...row, minutes: Math.max(5, row.minutes + by) } : row,
  ),
});

/** Rows that reality and the copy both changed since the copy first touched them, and that do not agree. */
export const clashes = (ledger: Ledger): Row[] =>
  ledger.reality.filter((row) => {
    const own = ledger.written[row.id];
    return own && own.base !== row.minutes && own.minutes !== row.minutes;
  });

export function merge(ledger: Ledger): Ledger {
  return {
    reality: ledger.reality.map((row) => ({
      ...row,
      minutes: ledger.written[row.id]?.minutes ?? row.minutes,
    })),
    written: {},
    merges: ledger.merges + 1,
  };
}
/** Settle one clash. Keeping reality drops what the copy wrote. Using the copy says it knows what reality says now. */
export function settle(ledger: Ledger, id: string, keep: "reality" | "copy"): Ledger {
  const { [id]: own, ...rest } = ledger.written;
  if (!own || keep === "reality") return { ...ledger, written: rest };
  return {
    ...ledger,
    written: { ...rest, [id]: { ...own, base: ledger.reality.find((r) => r.id === id)!.minutes } },
  };
}
