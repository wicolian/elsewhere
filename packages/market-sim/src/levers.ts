import { FERRIES, ISLES, STALL_PLOTS } from "./map.ts";
import type { FerryId, IsleId } from "./map.ts";
import { HOME_BY_ID, ISLE_IDS, makeRider, PLOT_BY_ID, POPUPS } from "./market.ts";
import { roads } from "./paths.ts";
import { chance, textNumber } from "./random.ts";
import { COSTS, LAST_ORDERS, LIMITS } from "./tuning.ts";
import { EVENING_ENDS } from "./types.ts";
import type { CityState, Order, PickRule, Rider, Rules } from "./types.ts";

/** Something that reaches a person outside the app. A world holds it until the merge. */
export type LeverEffect = {
  kind: "text" | "refund";
  label: string;
  to: { order: string; home: string; customer: string; coins: number }[];
  text: string;
};
export type LeverResult = { state: CityState; says: string; effects: LeverEffect[] };
/** A sentence for whoever pulled the lever. Nothing changed. */
export class LeverError extends Error { override name = "LeverError"; }

// Argument shapes are plain JSON Schema, so the same object checks a call and describes a tool to a model.
type IntArg = { type: "integer"; minimum: number; maximum: number; description: string };
type ChoiceArg<T extends string = string> = { type: "string"; enum: readonly T[]; description: string };
export type LeverArgs = Record<string, IntArg | ChoiceArg>;
type Values<A extends LeverArgs> = { [K in keyof A]: A[K] extends ChoiceArg<infer T> ? T : number };
export type Lever = { name: string; title: string; description: string; args: LeverArgs; pull(state: CityState, args: Record<string, unknown>): LeverResult };

const int = (minimum: number, maximum: number, description: string): IntArg => ({ type: "integer", minimum, maximum, description });
const oneOf = <T extends string>(choices: readonly T[], description: string): ChoiceArg<T> => ({ type: "string", enum: choices, description });
const anIsle = oneOf(ISLE_IDS, "Which isle.");
const aTime = int(0, EVENING_ENDS, "Market minute it ends. 0 is 6:00 pm, 270 is 10:30 pm, 300 is closing time.");

/** 270 becomes "10:30 pm". */
export function clock(minute: number): string {
  const m = Math.floor(minute);
  return `${((Math.floor(m / 60) + 5) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${m < 360 ? "pm" : "am"}`;
}
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function lever<const A extends LeverArgs>(def: { name: string; title: string; description: string; args: A; pull(s: CityState, a: Values<A>): Omit<LeverResult, "effects"> & { effects?: LeverEffect[] } }): Lever {
  return {
    ...def,
    pull(state, given) {
      for (const key of Object.keys(given)) if (!Object.hasOwn(def.args, key)) throw new LeverError(`${def.title} does not take "${key}".`);
      for (const [key, arg] of Object.entries(def.args)) {
        const value = given[key];
        if (arg.type === "string" ? !arg.enum.includes(value as string) : !Number.isInteger(value) || (value as number) < arg.minimum || (value as number) > arg.maximum)
          throw new LeverError(arg.type === "string" ? `${key} must be one of ${arg.enum.join(", ")}.` : `${key} must be a whole number from ${arg.minimum} to ${arg.maximum}.`);
      }
      return { effects: [], ...def.pull(state, given as Values<A>) };
    },
  };
}

const withRule = (s: CityState, rules: Partial<Rules>): CityState => ({ ...s, rules: { ...s.rules, ...rules } });
const isleOf = (o: Order): IsleId => HOME_BY_ID.get(o.home)!.isle;
const notPickedUp = (o: Order) => o.state === "cooking" || o.state === "ready";
const hireUntil = (s: CityState, until: number) => {
  if (until < s.city.minute + LIMITS.shortestHire) throw new LeverError(`Nobody comes for less than ${LIMITS.shortestHire} minutes. The earliest end is ${clock(Math.ceil(s.city.minute + LIMITS.shortestHire))}.`);
};
const person = (o: Order, coins = 0) => ({ order: o.key, home: o.home, customer: o.customer, coins });
/** Marks orders cancelled. The next run() books the refund, so a lever never writes the cash that reality keeps changing. */
const cancel = (s: CityState, gone: ReadonlySet<Order>): CityState =>
  ({ ...s, orders: s.orders.map((o) => (gone.has(o) ? { ...o, state: "lost" as const, rider: null, doneAt: null } : o)) });
const refund = (orders: Order[], where: string): LeverEffect => ({
  kind: "refund", label: `Refund ${count(orders.length, "customer")} on ${where}, ${orders.reduce((n, o) => n + o.price + o.tip, 0)} coins`,
  to: orders.map((o) => person(o, o.price + o.tip)), text: "We could not bring your dinner tonight. Your coins are back with you. Sorry.",
});

export const LEVERS: readonly Lever[] = [
  lever({
    name: "hire_ferry", title: "Hire a ferry",
    description: `Opens a ferry until a set time. The Kiln Ferry links Lantern Row to Kilnhill for ${COSTS.ferry.north * 30} coins a half hour. The Pier Ferry links Slipway to Moonpier for ${COSTS.ferry.south * 30}.`,
    args: { ferry: oneOf(["north", "south"] satisfies FerryId[], "north is the Kiln Ferry, south is the Pier Ferry."), until: aTime },
    pull(s, { ferry, until }) {
      hireUntil(s, until);
      return {
        state: { ...s, links: s.links.map((l) => (l.key === ferry ? { ...l, open: true, hiredUntil: until } : l)) },
        says: `Hire the ${FERRIES[ferry].name} until ${clock(until)}, ${COSTS.ferry[ferry] * 30} a half hour`,
      };
    },
  }),
  lever({
    name: "call_in_riders", title: "Call in extra riders",
    description: `Brings riders in at short notice for ${COSTS.hiredRider * 30} coins a half hour each, twice the usual wage. At most ${LIMITS.extraRiders} at once. They start on Slipway and roam.`,
    args: { count: int(1, LIMITS.extraRiders, "How many riders."), until: aTime },
    pull(s, { count: n, until }) {
      hireUntil(s, until);
      const already = s.riders.filter((r) => r.hired && r.shiftEnds > s.city.minute).length;
      if (already + n > LIMITS.extraRiders) throw new LeverError(`Only ${LIMITS.extraRiders - already} more riders are free tonight.`);
      const next = 1 + Math.max(-1, ...s.riders.map((r) => Number(r.key.slice(1))));
      return {
        state: { ...s, riders: [...s.riders, ...Array.from({ length: n }, (_, i) => makeRider(next + i, true, until))] },
        says: `Call in ${count(n, "extra rider")} until ${clock(until)}, ${COSTS.hiredRider * 30} a half hour each`,
      };
    },
  }),
  lever({
    name: "move_riders", title: "Move riders to an isle",
    description: "Riders moved to an isle wait there and only take orders cooked there. Worth it where a kitchen has plenty to send out. Riders moved to slipway roam the whole market again.",
    args: { isle: anIsle, count: int(1, 24, "How many riders.") },
    pull(s, { isle, count: n }) {
      const map = roads(s.links);
      const middle = STALL_PLOTS.find((p) => p.isle === isle)!.door;
      const effort = (r: Rider) => (r.base === "slipway" || isle === "slipway" ? 0 : 1000) + (r.carrying.length ? 100 : 0) + Math.min(99, map.distance(r.cell, middle));
      const moved = new Set(s.riders.filter((r) => r.base !== isle && r.shiftEnds > s.city.minute).sort((a, b) => effort(a) - effort(b)).slice(0, n));
      if (moved.size < n) throw new LeverError(`Only ${moved.size} riders can be moved to ${ISLES[isle].name}.`);
      return {
        state: { ...s, riders: s.riders.map((r) => (moved.has(r) ? { ...r, base: isle } : r)) },
        says: isle === "slipway" ? `Let ${count(n, "rider")} roam the whole market again` : `Move ${count(n, "rider")} to ${ISLES[isle].name}`,
      };
    },
  }),
  lever({
    name: "set_batch", title: "Set how many orders a rider takes",
    description: "How many orders one rider may carry at once, when the stalls and the homes are close together. More feeds more people per trip, but riders walk slower and the last one on the round waits longer.",
    args: { size: int(1, 4, "Orders per trip.") },
    pull(s, { size }) {
      return { state: withRule(s, { batch: size as Rules["batch"] }), says: size === 1 ? "Riders carry one order at a time" : `Riders carry up to ${size} orders at a time` };
    },
  }),
  lever({
    name: "set_pick_rule", title: "Choose who gets fed first",
    description: "oldest: whoever has waited longest. nearest: the shortest trips first, so far homes wait. hot: the freshest dishes first, so more arrive on time and the unlucky ones wait for good.",
    args: { rule: oneOf(["oldest", "nearest", "hot"] satisfies PickRule[], "The rule riders follow.") },
    pull(s, { rule }) {
      return { state: withRule(s, { pick: rule }), says: { oldest: "Riders take the longest waiting order first", nearest: "Riders take the shortest trips first", hot: "Riders take the freshest dishes first" }[rule] };
    },
  }),
  lever({
    name: "set_fee", title: "Set the delivery fee",
    description: "The fee for new orders to one isle. Normally 4. A higher fee earns more per order and brings fewer orders.",
    args: { isle: anIsle, coins: int(0, 10, "Coins per order.") },
    pull(s, { isle, coins }) {
      return { state: withRule(s, { fee: { ...s.rules.fee, [isle]: coins } }), says: `Charge ${coins} for delivery to ${ISLES[isle].name}` };
    },
  }),
  lever({
    name: "set_promise", title: "Set the promised time",
    description: "Minutes promised to new orders on one isle. Normally 26. A longer promise is easier to keep and brings fewer orders. Orders already placed keep their old promise.",
    args: { isle: anIsle, minutes: int(15, LIMITS.longestPromise, "Minutes from order to door.") },
    pull(s, { isle, minutes }) {
      return { state: withRule(s, { promise: { ...s.rules.promise, [isle]: minutes } }), says: `Promise ${ISLES[isle].name} dinner in ${minutes} minutes` };
    },
  }),
  lever({
    name: "pause_orders", title: "Pause new orders",
    description: `Takes no new orders from one isle until a set time. Riders catch up, the market earns nothing there, and everyone turned away gets a ${COSTS.pausedCredit} coin voucher. Many are angry anyway. A time that has passed opens it again.`,
    args: { isle: anIsle, until: aTime },
    pull(s, { isle, until }) {
      return {
        state: withRule(s, { pausedUntil: { ...s.rules.pausedUntil, [isle]: until } }),
        says: until <= s.city.minute ? `Take orders from ${ISLES[isle].name} again` : `Take no new orders from ${ISLES[isle].name} until ${clock(until)}`,
      };
    },
  }),
  lever({
    name: "cancel_orders", title: "Cancel and refund late orders",
    description: "Cancels the orders of one isle that are past their promise by some minutes and not picked up yet, and refunds them. The market still owes the stalls half of each dish.",
    args: { isle: anIsle, late: int(-15, 30, "Minutes past the promise. Negative also cancels orders that are not late yet.") },
    pull(s, { isle, late }) {
      const gone = s.orders.filter((o) => notPickedUp(o) && isleOf(o) === isle && s.city.minute - o.promisedAt >= late);
      if (!gone.length) throw new LeverError(`No waiting order on ${ISLES[isle].name} is that late.`);
      return {
        state: cancel(s, new Set(gone)), says: `Cancel and refund ${count(gone.length, "order")} on ${ISLES[isle].name}`,
        effects: [refund(gone, ISLES[isle].name)],
      };
    },
  }),
  lever({
    name: "text_customers", title: "Tell customers the truth",
    description: "Texts everyone waiting on one isle that dinner will be late. They stay patient for longer. About one in ten cancels, and new orders there drop a little for the rest of the night. It does not make anything arrive sooner.",
    args: { isle: anIsle, minutes: int(5, 20, "How much later to say it will be.") },
    pull(s, { isle, minutes }) {
      if (s.rules.patience[isle] >= minutes) throw new LeverError(`${ISLES[isle].name} has already been told to expect ${s.rules.patience[isle]} more minutes.`);
      const told = s.orders.filter((o) => (notPickedUp(o) || o.state === "onway") && isleOf(o) === isle);
      const gone = told.filter((o) => notPickedUp(o) && !o.visitor && chance(textNumber(o.key), 3) < 0.1);
      const name = ISLES[isle].name;
      const effects: LeverEffect[] = [];
      if (told.length) effects.push({ kind: "text", label: `Text ${count(told.length, "customer")} on ${name}`, to: told.map((o) => person(o)), text: `The storm has slowed us down. Your dinner may be ${minutes} minutes late. Tell us if you would rather have your coins back.` });
      if (gone.length) effects.push(refund(gone, name));
      return { state: withRule(cancel(s, new Set(gone)), { patience: { ...s.rules.patience, [isle]: minutes } }), says: `Tell ${name} to expect dinner ${minutes} minutes late`, effects };
    },
  }),
  lever({
    name: "open_popup", title: "Open a pop-up kitchen",
    description: `Opens a small kitchen on one isle that cooks for that isle only, so those dinners cross no bridge. ${COSTS.popup * 30} coins a half hour until last orders at ${clock(LAST_ORDERS)}. One per isle.`,
    args: { isle: anIsle },
    pull(s, { isle }) {
      if (s.stalls.some((x) => x.popup && PLOT_BY_ID.get(x.plot)!.isle === isle)) throw new LeverError(`${ISLES[isle].name} already has a pop-up kitchen.`);
      const taken = new Set(s.stalls.map((x) => x.plot));
      const plot = STALL_PLOTS.find((p) => p.isle === isle && !taken.has(p.id));
      if (!plot) throw new LeverError(`There is no free pontoon on ${ISLES[isle].name}.`);
      const [name, dish, price, cookMin] = POPUPS[isle];
      return {
        state: { ...s, stalls: [...s.stalls, { key: plot.id, plot: plot.id, name, dish, price, cookMin, open: true, popup: true }] },
        says: `Open a pop-up kitchen on ${ISLES[isle].name}, ${COSTS.popup * 30} a half hour`,
      };
    },
  }),
];

const BY_NAME = new Map(LEVERS.map((l) => [l.name, l]));
export function pullLever(state: CityState, name: string, args: Record<string, unknown>): LeverResult {
  const found = BY_NAME.get(name);
  if (!found) throw new LeverError(`There is no lever called "${name}".`);
  return found.pull(state, args);
}
/** The levers as JSON Schema function tools. */
export const LEVER_TOOLS = LEVERS.map(({ name, description, args }) => ({
  name, description, parameters: { type: "object" as const, properties: args, required: Object.keys(args), additionalProperties: false as const },
}));
