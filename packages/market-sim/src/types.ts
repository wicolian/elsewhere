import type { IsleId, LinkId } from "./map.ts";

/** Market minutes. 0 is 6:00 pm. */
export type Minute = number;
export const MIN_PER_REAL_MS = 0.0005;
export const EVENING_ENDS: Minute = 300;

/** Corner points with times. A stop that repeats a cell is a wait. */
export type Leg = { stops: { cell: number; at: Minute }[]; why: "pickup" | "deliver" | "move" };
/** A rider based on Slipway roams. Any other base means they wait there and only take orders cooked there. */
export type Rider = { key: string; name: string; cell: number; base: IsleId; hired: boolean; shiftEnds: Minute; leg: Leg | null; carrying: string[] };
export type OrderState = "cooking" | "ready" | "onway" | "done" | "lost";
export type Order = {
  key: string; stall: string; home: string; dish: string; price: number;
  /** The delivery fee the customer agreed to. */
  tip: number;
  placedAt: Minute; promisedAt: Minute; readyAt: Minute; state: OrderState; rider: string | null;
  /** Null on a lost order means a lever cancelled it and the next run() has yet to book the refund. */
  doneAt: Minute | null;
  customer: string; visitor: boolean;
};
export type Stall = { key: string; plot: string; name: string; dish: string; price: number; cookMin: number; open: boolean; popup: boolean };
export type Link = { key: LinkId; open: boolean; hiredUntil: Minute | null };
export type PickRule = "oldest" | "nearest" | "hot";
export type PerIsle = Record<IsleId, number>;
export type Rules = { batch: 1 | 2 | 3 | 4; pick: PickRule; fee: PerIsle; promise: PerIsle; pausedUntil: PerIsle; patience: PerIsle };
export type Storm = { from: Minute; until: Minute; broke: LinkId };
/** Running totals, so finished orders never have to be loaded again. Busy and shift are rider minutes. */
export type Tally = { onTime: number; late: number; lost: number; angry: number; busy: number; shift: number };
export type City = { minute: Minute; cash: number; storm: Storm | null; seed: number; tally: Tally };
export type CityState = { city: City; rules: Rules; riders: Rider[]; orders: Order[]; stalls: Stall[]; links: Link[] };

export type Stats = {
  minute: Minute; done: number; onTime: number; late: number; lost: number; waiting: number; cash: number; angry: number;
  /** Percent of the riders' paid time spent on a job. */
  load: number;
};
export type Storyline = { stormAt: Minute | null };
/** Compact on purpose: one evening must fit in one small document. */
export type Trace = {
  from: Minute; until: Minute;
  /** Rider index, then cell, minute, cell, minute, ... at the corners. Between legs a rider stands at the last cell. */
  legs: number[][];
  marks: [Minute, "placed" | "done" | "late" | "lost" | "storm" | "ferry", number][];
  curve: Stats[];
};
