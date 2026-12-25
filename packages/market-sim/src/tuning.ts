import type { Minute, Storyline } from "./types.ts";

/** Every number that shapes the evening, in one place. Coins and market minutes. */
export const STORYLINE: Storyline = { stormAt: 130 };
export const STORM_LASTS: Minute = 160;
export const LAST_ORDERS: Minute = 285;

/** Coins a minute, except where a comment says otherwise. */
export const COSTS = {
  rider: 0.25,
  hiredRider: 0.5,
  ferry: { north: 2, south: 1.5 },
  popup: 1,
  /** Part of the dish price that is the stall's, owed even when the order is refunded. */
  stallShare: 0.5,
  /** Coins given back for each late delivery. */
  lateCredit: 12,
  /** Voucher for each person who finds their isle paused. */
  pausedCredit: 5,
};
export const PACE = {
  tilesPerMinute: 2.8,
  inStorm: 0.85,
  /** Slower by this much for every parcel after the first. */
  perExtraParcel: 0.05,
  /** Riders start walking to a stall this long before the dish is ready. */
  setOffEarly: 5,
  batchStallGap: 14,
  batchHomeGap: 14,
  /** How much more a pop-up tempts its own isle than one ordinary stall does. */
  popupPull: 30,
  /** How long after a bridge breaks riders still walk up to it, and how long they stand there. */
  newsTravels: 10,
  stuckAtLeast: 4,
  stuckUpTo: 5,
};
export const HURT = {
  /** Minutes past the promise before a customer is angry, and before one still waiting for pickup gives up. */
  angryAfter: 6,
  givesUpAfter: 18,
  /** Share of people who are angry when they find their isle paused. */
  angryWhenPaused: 0.4,
  /** Bad news puts people off: share of new orders lost per minute of patience asked for. */
  newsPerMinute: 0.01,
};

export const DEMAND = {
  /** Orders per home per minute at the height of the storm. */
  peak: 0.0054,
  /** People order more when it pours. */
  inStorm: 1.15,
  /** A calm start, dinner at 8 pm, a slow end. */
  curve: [[0, 0.35], [60, 0.55], [110, 0.95], [150, 1], [200, 0.9], [285, 0.35]] as [Minute, number][],
};
/** Orders per home per minute if it were pouring. */
export function demandAt(t: Minute): number {
  const { curve, peak } = DEMAND;
  const k = curve.findIndex(([m]) => m >= t);
  if (k < 1) return peak * curve.at(k)![1];
  const [m0, v0] = curve[k - 1]!, [m1, v1] = curve[k]!;
  return peak * (v0 + ((v1 - v0) * (t - m0)) / (m1 - m0));
}
export const feeAppeal = (fee: number): number => Math.min(1.5, Math.exp(-0.17 * (fee - 4)));
export const promiseAppeal = (promise: number): number => Math.min(1.25, Math.exp(-0.07 * (promise - 26)));
export const LIMITS = { extraRiders: 12, shortestHire: 30, longestPromise: 36 };
