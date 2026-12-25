// The engine in miniature: one table, one world, one field to change. The real one is packages/elsewhere, and files what
// changed by place as well. A table without an index has no places, so here each change is filed once, in none.
type Minute = number;
export type Row = { id: string; title: string; start: Minute };
/** What a world wrote in a row, and what the row was when the world opened. */
type Own = { id: string; doc: Minute; base: Minute };
type Kept = { id: string; epoch: number; before: Minute };
export type Ledger = {
  rows: Row[];
  epoch: number;
  history: Kept[];
  /** The epoch it left in, and what it changed. */
  world: { epoch: number; overlay: Own[] } | null;
  /** What became of the last world. Its row says so for a week. */
  last: "merged" | "discarded" | null;
};
export type From = "own" | "history" | "table";
export type Clash = { row: Row; base: Minute; world: Minute };
export type Side = "reality" | "world";

const at = (hour: number, minutes = 0): Minute => hour * 60 + minutes;
export const START: Ledger = {
  rows: [
    { id: "dentist", title: "Dentist", start: at(10) },
    { id: "pitch", title: "Big pitch", start: at(11, 30) },
    { id: "lunch", title: "Lunch with Dad", start: at(13) },
    { id: "pickup", title: "Pick up Leo", start: at(15) },
    { id: "swim", title: "Swimming", start: at(16) },
  ],
  epoch: 4,
  history: [],
  world: null,
  last: null,
};

/** A world remembers the epoch it leaves in. A new one begins only if something was kept in this one. */
export const open = (ledger: Ledger): Ledger => {
  const epoch = ledger.epoch + (ledger.history.length ? 1 : 0);
  return { ...ledger, epoch, world: { epoch, overlay: [] } };
};

/** A row as the world has it: its own, or else the first thing kept since it left, or else what the table says now. */
export function seen({ world, history, rows }: Ledger, id: string): { start: Minute; from: From } {
  const own = world?.overlay.find((row) => row.id === id);
  if (own) return { start: own.doc, from: "own" };
  const kept = history.find((row) => row.id === id && row.epoch >= world!.epoch);
  if (kept) return { start: kept.before, from: "history" };
  return { start: rows.find((row) => row.id === id)!.start, from: "table" };
}

/** A real write keeps what the row was, if a world is open and this is the first write to it in this epoch. */
export function write(ledger: Ledger, id: string, start: Minute): Ledger {
  const { epoch, history, world, rows } = ledger;
  const before = rows.find((row) => row.id === id)!.start;
  const kept = !world || history.some((row) => row.id === id && row.epoch === epoch);
  return {
    ...ledger,
    history: kept ? history : [...history, { id, epoch, before }],
    rows: rows.map((row) => (row.id === id ? { ...row, start } : row)),
  };
}

export function writeInWorld(ledger: Ledger, id: string, doc: Minute): Ledger {
  const { epoch, overlay } = ledger.world!;
  const mine = overlay.find((row) => row.id === id);
  const next = mine
    ? overlay.map((row) => (row === mine ? { ...row, doc } : row))
    : [...overlay, { id, doc, base: seen(ledger, id).start }];
  return { ...ledger, world: { epoch, overlay: next } };
}

const changed = (own: Own) => own.doc !== own.base;
const now = (ledger: Ledger, id: string) => ledger.rows.find((row) => row.id === id)!;

/** Three versions of a row are compared: as it was, as it is, and as the world has it. */
export const clashes = (ledger: Ledger): Clash[] =>
  (ledger.world?.overlay ?? []).flatMap((own) => {
    const row = now(ledger, own.id);
    const both = changed(own) && row.start !== own.base && row.start !== own.doc;
    return both ? [{ row, base: own.base, world: own.doc }] : [];
  });

/** All of it, or on a clash without an answer nothing. */
export function merge(ledger: Ledger, settle: Record<string, Side>): Ledger | null {
  const open = clashes(ledger);
  if (open.some(({ row }) => !settle[row.id])) return null;
  const wins = (own: Own) => changed(own) && settle[own.id] !== "reality";
  const steps = new Map(ledger.world!.overlay.filter(wins).map(({ id, doc }) => [id, doc]));
  const rows = ledger.rows.map((row) => ({ ...row, start: steps.get(row.id) ?? row.start }));
  return { ...close(ledger, "merged"), rows };
}

/** Leave again, from the table as it is now. What both sides changed stays a clash. */
export function refresh(ledger: Ledger): Ledger {
  const clash = new Set(clashes(ledger).map(({ row }) => row.id));
  const overlay = ledger.world!.overlay.flatMap((own) => {
    const { start } = now(ledger, own.id);
    if (own.base === start || clash.has(own.id)) return [own];
    return []; // reality moved, and the world either left the row alone or wants the same
  });
  const next = open(ledger);
  return { ...next, history: [], world: { epoch: next.epoch, overlay } };
}

export const discard = (ledger: Ledger) => close(ledger, "discarded");
/** Nobody looks back any more, so nothing is kept. */
const close = (ledger: Ledger, last: Ledger["last"]): Ledger => ({
  ...ledger,
  history: [],
  world: null,
  last,
});
