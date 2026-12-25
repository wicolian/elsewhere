// The agents' toolbox: every lever's public mutation under its lever name, and the same levers described for a model.
import { LEVER_TOOLS } from "market-sim";
import type { FunctionReference } from "convex/server";
import { api } from "./_generated/api";
import type { Tool } from "./model";
import type { Wish } from "./schema";

type LeverRef = FunctionReference<"mutation", "public", Record<string, unknown>, string>;
const { levers } = api;
export const TOOLS: Record<string, LeverRef> = Object.fromEntries(Object.entries({
  hire_ferry: levers.hireFerry, call_in_riders: levers.callInRiders, move_riders: levers.moveRiders,
  set_batch: levers.setBatch, set_pick_rule: levers.setPickRule, set_fee: levers.setFee, set_promise: levers.setPromise,
  pause_orders: levers.pauseOrders, cancel_orders: levers.cancelOrders, text_customers: levers.textCustomers,
  open_popup: levers.openPopup,
}).map(([name, ref]) => [name, ref as unknown as LeverRef]));

const own = (name: string, description: string): Tool =>
  ({ type: "function", function: { name, description, parameters: { type: "object", properties: {}, additionalProperties: false } } });

/** Everything a model may call. A lever the visitor ruled out is not on the list at all. */
export const toolsFor = (wish: Wish): Tool[] => [
  ...LEVER_TOOLS.filter(({ name }) => !wish.banned.includes(name)).map((lever): Tool => ({ type: "function", function: lever })),
  own("dream", "Live the rest of tonight in a copy of your world, with every lever you have pulled so far. Tells you how it went."),
  own("start_over", "Undo every lever you have pulled and go back to the city as it is right now."),
  own("finish", "Stop. Your best evening so far becomes your plan."),
];
