import type { IsleId, LinkId } from "./map.ts";

/** Market minutes. 0 is 6:00 pm. */
export type Minute = number;
export const MIN_PER_REAL_MS = 0.0005;
export const EVENING_ENDS: Minute = 300;

export type Leg = { stops: { cell: number; at: Minute }[]; why: "pickup" | "deliver" | "move" };
export type Rider = { key: string; name: string; cell: number; base: IsleId; hired: boolean; shiftEnds: Minute; leg: Leg | null; carrying: string[] };
export type OrderState = "cooking" | "ready" | "onway" | "done" | "lost";
export type Order = {
  key: string; stall: string; home: string; dish: string; price: number; tip: number;
  placedAt: Minute; promisedAt: Minute; readyAt: Minute; state: OrderState; rider: string | null; doneAt: Minute | null;
  customer: string; visitor: boolean;
};
export type Stall = { key: string; plot: string; name: string; dish: string; price: number; cookMin: number; open: boolean; popup: boolean };
export type Link = { key: LinkId; open: boolean; hiredUntil: Minute | null };
export type PickRule = "oldest" | "nearest" | "hot";
export type PerIsle = Record<IsleId, number>;
export type Rules = { batch: 1 | 2 | 3 | 4; pick: PickRule; fee: PerIsle; promise: PerIsle; pausedUntil: PerIsle; patience: PerIsle };
export type Storm = { from: Minute; until: Minute; broke: LinkId };
export type City = { minute: Minute; cash: number; storm: Storm | null; seed: number };
export type CityState = { city: City; rules: Rules; riders: Rider[]; orders: Order[]; stalls: Stall[]; links: Link[] };

export type Stats = { minute: Minute; done: number; onTime: number; late: number; lost: number; waiting: number; cash: number; angry: number };
/** Compact on purpose: one evening must fit in one small document. */
export type Trace = {
  from: Minute; until: Minute;
  /** rider index, then cell, minute, cell, minute, ... at the corners of the path */
  legs: number[][];
  marks: [Minute, "placed" | "done" | "late" | "lost" | "storm" | "ferry", number][];
  curve: Stats[];
};
