// The levers of the market. These are the app's own functions: the owner pulls them on the live city, and an agent
// pulls the very same ones inside its world. The rules and the sentences live in the simulator, next to what they do.
import { LeverError, pullLever } from "market-sim";
import { v } from "convex/values";
import type { PropertyValidators } from "convex/values";
import { internal } from "./_generated/api";
import { owned, refuse } from "./access";
import { load, save } from "./city";
import type { Part } from "./city";
import { mutation } from "./elsewhere";
import { limiter } from "./limits";
import { isleId } from "./schema";

/** `parts` is what the lever has to read, besides the rules. */
const lever = <Args extends PropertyValidators>(name: string, parts: Part[], args: Args) =>
  mutation({
    args: { city: v.id("cities"), visitor: v.string(), ...args },
    returns: v.string(),
    handler: async (ctx, { city, visitor, ...given }) => {
      const row = await owned(ctx, city as never, visitor as string);
      if (!ctx.world && !(await limiter.limit(ctx, "leverPerVisitor", { key: visitor as string })).ok)
        refuse("That is a lot of changes at once. Wait a few seconds.");
      const before = await load(ctx, row, parts);
      const { state, says, effects } = pull(before.state, name, given);
      await save(ctx, before, state);
      for (const { kind, label, to, text } of effects)
        await ctx.effect(kind, { label, payload: { city: row._id, kind, to, text }, run: internal.messages.deliver });
      if (!ctx.world) await ctx.db.insert("notes", { city: row._id, at: row.minute, text: `${says}.` });
      return says;
    },
  });

/** The simulator explains a refusal in a sentence. Pass it on to whoever asked. */
const pull: typeof pullLever = (...args) => {
  try {
    return pullLever(...args);
  } catch (error) {
    if (error instanceof LeverError) refuse(error.message);
    throw error;
  }
};

const until = v.number();
export const hireFerry = lever("hire_ferry", ["links"], { ferry: v.union(v.literal("north"), v.literal("south")), until });
export const callInRiders = lever("call_in_riders", ["riders"], { count: v.number(), until });
export const moveRiders = lever("move_riders", ["riders", "links"], { isle: isleId, count: v.number() });
export const setBatch = lever("set_batch", [], { size: v.number() });
export const setPickRule = lever("set_pick_rule", [], { rule: v.union(v.literal("oldest"), v.literal("nearest"), v.literal("hot")) });
export const setFee = lever("set_fee", [], { isle: isleId, coins: v.number() });
export const setPromise = lever("set_promise", [], { isle: isleId, minutes: v.number() });
export const pauseOrders = lever("pause_orders", [], { isle: isleId, until });
export const cancelOrders = lever("cancel_orders", ["orders"], { isle: isleId, late: v.number() });
export const textCustomers = lever("text_customers", ["orders"], { isle: isleId, minutes: v.number() });
export const openPopup = lever("open_popup", ["stalls"], { isle: isleId });
