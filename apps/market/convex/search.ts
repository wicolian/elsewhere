// The eight temperaments, and what they do when no model is configured: a plain search over the same levers and dreams.
import { COSTS, EVENING_ENDS, ISLES, LAST_ORDERS, LEVERS, tileAt, xy } from "market-sim";
import type { IsleId, Stats, Trace } from "market-sim";
import type { Wish } from "./schema";

export type Pull = { name: string; args: Record<string, string | number> };
export type Mix = Pull[];
/** What a dream tells an agent. */
export type Evening = { stats: Stats; onTimePct: number; isles: Record<IsleId, { done: number; late: number; lost: number }> };
export type Care = Wish["care"];

/** How each isle fared, read from the marks a dream leaves at every front door. */
export function byIsle(marks: Trace["marks"]): Evening["isles"] {
  const isles = Object.fromEntries(Object.keys(ISLES).map((isle) => [isle, { done: 0, late: 0, lost: 0 }])) as Evening["isles"];
  for (const [, kind, cell] of marks) {
    const isle = tileAt(...xy(cell))?.isle;
    if (!isle || (kind !== "done" && kind !== "late" && kind !== "lost")) continue;
    if (kind !== "lost") isles[isle].done++;
    if (kind !== "done") isles[isle][kind]++;
  }
  return isles;
}

/** One number for a whole evening, higher is better. 25 dinners on time weigh as much as 400 coins or 20 angry people.
 *  It counts dinners and not a percentage, because a long promise wins the percentage by feeding fewer people. */
export function score({ stats, isles }: Evening, care: Care, focus: IsleId | null): number {
  const total = care.time * (stats.onTime + stats.late / 3) / 2.5 + (care.cash * stats.cash) / 40 - (care.people * (stats.angry + stats.lost)) / 2;
  if (!focus) return total;
  const { done, late, lost } = isles[focus];
  return total + (done + lost ? (150 * (done - late)) / (done + lost) : 0);
}

/** What hiring in this mix costs from `minute` on. Fees, promises and rules cost nothing up front. */
export function hiringCost(mix: Mix, minute: number): number {
  return mix.reduce((sum, { name, args }) => {
    const minutes = Math.max(0, Number(args.until ?? LAST_ORDERS) - minute);
    if (name === "hire_ferry") return sum + minutes * COSTS.ferry[args.ferry as "north" | "south"];
    if (name === "call_in_riders") return sum + minutes * COSTS.hiredRider * Number(args.count);
    return name === "open_popup" ? sum + minutes * COSTS.popup : sum;
  }, 0);
}

/** Pulling a lever again replaces what it did before, unless it was for another isle or another ferry. */
export const sameLever = (a: Pull, b: Pull) => a.name === b.name && a.args.isle === b.args.isle && a.args.ferry === b.args.ferry;
export const withPull = (mix: Mix, pull: Pull): Mix => [...mix.filter((one) => !sameLever(one, pull)), pull];

export type Temper = {
  name: string; temper: string;
  /** Told to a model in its own words. */
  brief: string;
  care: Care;
  /** Looks at what the others found before its second try. */
  borrows?: true;
  open(at: Scene): Mix;
  /** Ideas to try one by one. Whatever makes the evening better stays. */
  ideas(at: Scene): Pull[];
};
/** Where the plan starts from. `hurt` is the isle to help first. */
export type Scene = { minute: number; hurt: IsleId };

const p = (name: string, args: Pull["args"]): Pull => {
  // Stay inside whatever range the lever allows.
  const shape = LEVERS.find((lever) => lever.name === name)!.args;
  return { name, args: Object.fromEntries(Object.entries(args).map(([key, value]) => {
    const arg = shape[key]!;
    return [key, arg.type === "integer" ? Math.round(Math.min(arg.maximum, Math.max(arg.minimum, value as number))) : value];
  })) };
};
const ferryTo = (isle: IsleId, until: number) => p("hire_ferry", { ferry: isle === "moonpier" ? "south" : "north", until });
const extra = (count: number, until: number) => p("call_in_riders", { count, until });
const late = (minutes: number) => Math.min(EVENING_ENDS, minutes);

export const TEMPERS: Temper[] = [
  {
    name: "Keeper", temper: "keeps every promise", care: { time: 2, cash: 0.7, people: 1 },
    brief: "You care most about dinner arriving when it was promised.",
    open: ({ hurt }) => [ferryTo(hurt, LAST_ORDERS), p("open_popup", { isle: hurt }), p("set_batch", { size: 2 })],
    ideas: ({ hurt }) => [p("set_promise", { isle: hurt, minutes: 36 }), p("set_pick_rule", { rule: "nearest" }), extra(4, LAST_ORDERS), p("set_fee", { isle: hurt, coins: 6 })],
  },
  {
    name: "Purse", temper: "guards the money", care: { time: 0.8, cash: 2, people: 0.8 },
    brief: "You care most about how many coins are left at closing time.",
    open: ({ hurt }) => [p("set_fee", { isle: hurt, coins: 7 }), p("set_batch", { size: 2 }), p("set_pick_rule", { rule: "nearest" })],
    ideas: ({ hurt }) => [p("open_popup", { isle: hurt }), p("set_batch", { size: 3 }), p("set_fee", { isle: hurt, coins: 9 }), ferryTo(hurt, 225)],
  },
  {
    name: "Crew", temper: "looks after the riders", care: { time: 1, cash: 0.8, people: 1.2 },
    brief: "You care most about riders not being worn out. Watch their load, the percent of paid time spent on a job.",
    open: ({ hurt }) => [extra(6, LAST_ORDERS), p("open_popup", { isle: hurt })],
    ideas: ({ minute, hurt }) => [ferryTo(hurt, 255), p("set_fee", { isle: hurt, coins: 6 }), p("set_batch", { size: 2 }), p("pause_orders", { isle: hurt, until: late(minute + 25) })],
  },
  {
    name: "Neighbour", temper: "solves it on the isle itself", care: { time: 1.2, cash: 1, people: 1 },
    brief: "You like local answers: food cooked and carried on the isle where it is eaten.",
    open: ({ hurt }) => [p("open_popup", { isle: hurt }), p("move_riders", { isle: hurt, count: 6 }), p("set_promise", { isle: hurt, minutes: 32 })],
    ideas: ({ hurt }) => [p("set_batch", { size: 2 }), p("move_riders", { isle: hurt, count: 10 }), p("set_pick_rule", { rule: "hot" }), ferryTo(hurt, 255)],
  },
  {
    name: "Candour", temper: "tells customers the truth", care: { time: 1, cash: 0.8, people: 2 },
    brief: "You would rather give honest bad news early than a surprise late.",
    open: ({ hurt }) => [p("text_customers", { isle: hurt, minutes: 15 }), p("set_promise", { isle: hurt, minutes: 40 }), p("open_popup", { isle: hurt })],
    ideas: ({ hurt }) => [ferryTo(hurt, LAST_ORDERS), p("set_batch", { size: 2 }), p("cancel_orders", { isle: hurt, late: 5 }), p("set_pick_rule", { rule: "nearest" })],
  },
  {
    name: "Bold", temper: "goes big and early", care: { time: 1.6, cash: 0.5, people: 1.4 },
    brief: "You would rather do too much than too little.",
    open: ({ hurt }) => [ferryTo(hurt, LAST_ORDERS), extra(8, LAST_ORDERS), p("open_popup", { isle: hurt }), p("set_batch", { size: 2 }), p("set_pick_rule", { rule: "nearest" })],
    ideas: ({ minute, hurt }) => [extra(12, LAST_ORDERS), p("set_promise", { isle: hurt, minutes: 36 }), p("pause_orders", { isle: hurt, until: late(minute + 20) }), p("set_batch", { size: 3 })],
  },
  {
    name: "Feather", temper: "changes as little as possible", care: { time: 1, cash: 1.2, people: 1 },
    brief: "You want the smallest plan that works. Two or three levers at the very most.",
    open: ({ hurt }) => [ferryTo(hurt, 255)],
    ideas: ({ hurt }) => [p("set_batch", { size: 2 }), p("set_pick_rule", { rule: "nearest" }), p("open_popup", { isle: hurt })],
  },
  {
    name: "Magpie", temper: "borrows what works", care: { time: 1, cash: 1, people: 1 }, borrows: true,
    brief: "You start from the best plan another agent has found so far and try to improve it.",
    open: ({ hurt }) => [ferryTo(hurt, LAST_ORDERS), p("set_pick_rule", { rule: "nearest" })],
    ideas: ({ minute, hurt }) => [p("open_popup", { isle: hurt }), p("set_fee", { isle: hurt, coins: 7 }), p("pause_orders", { isle: hurt, until: late(minute + 30) }), extra(4, 255)],
  },
];

/** An agent's own taste, bent towards what the visitor asked for. */
export function careOf(index: number, wish: Wish): Care {
  const { time, cash, people } = TEMPERS[index]!.care;
  return { time: time * wish.care.time, cash: cash * wish.care.cash, people: people * wish.care.people };
}

export type Hands = {
  /** Live tonight with this mix, and say whether it was the best evening so far. */
  tryOut(mix: Mix): Promise<{ best: boolean }>;
  /** The best plan any other agent has so far. */
  peek(): Promise<Mix | null>;
};

/** Start with one mix, then change one thing at a time and keep what helps. Returns the best mix it lived. */
export async function search(temper: Temper, scene: Scene, wish: Wish, dreams: number, hands: Hands): Promise<Mix> {
  const fits = (mix: Mix) => {
    const kept = mix.filter((pull) => !wish.banned.includes(pull.name));
    while (wish.budget !== null && hiringCost(kept, scene.minute) > wish.budget)
      kept.splice(kept.findLastIndex((pull) => hiringCost([pull], scene.minute) > 0), 1);
    return kept;
  };
  const ideas = temper.ideas(scene);
  let best = fits(temper.open(scene));
  await hands.tryOut(best);
  for (let lived = 1; lived < dreams; ) {
    const lead = temper.borrows && lived === 1 ? await hands.peek() : null;
    const idea = lead ? null : ideas.shift();
    if (!lead && !idea) break;
    const next = fits(lead ?? withPull(best, idea!));
    if (JSON.stringify(next) === JSON.stringify(best)) continue;
    if ((await hands.tryOut(next)).best) best = next;
    lived++;
  }
  return best;
}

/** The isle to help first: the one asked about, or the one behind the broken bridge. */
export const sceneFor = (minute: number, wish: Wish): Scene => ({ minute, hurt: wish.focus ?? "kilnhill" });
