import { BRIDGES, DEPOT_CELLS, FERRIES, HOMES, ISLES, STALL_PLOTS } from "./map.ts";
import type { IsleId, LinkId, Plot } from "./map.ts";
import { chance, textNumber } from "./random.ts";
import { EVENING_ENDS } from "./types.ts";
import type { CityState, Order, PerIsle, Rider, Stall } from "./types.ts";

export const ISLE_IDS = Object.keys(ISLES) as IsleId[];
export const HOME_BY_ID: ReadonlyMap<string, Plot> = new Map(HOMES.map((p) => [p.id, p]));
export const PLOT_BY_ID: ReadonlyMap<string, Plot> = new Map(STALL_PLOTS.map((p) => [p.id, p]));

// Name, dish, price in coins, minutes to cook.
const MENU: [string, string, number, number][] = [
  ["Tin Roof", "Smoked duck rice", 34, 5], ["Brown Paper", "Egg hopper", 14, 3],
  ["Six Seeds", "Pumpkin borani", 19, 5], ["After School", "Fried breadfruit", 12, 3],
  ["Driftwood", "Crab pepper fry", 37, 7], ["Griddle Nine", "Cabbage pancake", 19, 6],
  ["Cloud Ear", "Black vinegar noodles", 23, 4], ["Two Quays", "Clam toast", 17, 4],
  ["In a Pinch", "Salt plum shaved ice", 10, 2], ["Red Kettle", "Lamb harira", 29, 5],
  ["Smoke Ring", "Charred leek pie", 26, 6], ["Diving Bell", "Squid ink croquettes", 31, 7],
  ["Little Anvil", "Potato vareniki", 21, 5], ["Round Trip", "Sesame simit", 11, 3],
  ["Crackle", "Crispy pork belly", 32, 5], ["Four Limes", "Green papaya salad", 18, 4],
  ["Cinder", "Roast corn chaat", 13, 4], ["Sticky Fingers", "Jackfruit buns", 16, 4],
  ["Tea Break", "Cardamom rusks", 9, 2], ["Sun Dial", "Saffron mussels", 35, 6],
  ["New Leaf", "Grape leaf rolls", 21, 4], ["The Sprout", "Pea kachori", 14, 5],
  ["Moss Pot", "Wild mushroom congee", 20, 3], ["Blue Plate", "Sardine escabeche", 24, 5],
  ["Last Landing", "Jerk chicken", 27, 6], ["Pocket Money", "Spinach fatayer", 12, 4],
  ["Brick Oven", "Honey cheese flatbread", 23, 6], ["Paper Sail", "Fish amok", 33, 7],
  ["Swallow Tail", "Lime leaf tofu", 22, 4], ["Apricot Pit", "Walnut baklava", 16, 2],
  ["South Wind", "Millet dosa", 17, 5], ["Green Glass", "Pandan custard", 12, 3],
  ["Big Spoon", "Groundnut stew", 22, 4], ["Cold Front", "Buckwheat noodles", 21, 5],
  ["Little Press", "Paneer kati roll", 20, 4], ["Night Shift", "Coffee flan", 13, 2],
  ["Marigold", "Chicken tinga tostada", 26, 5], ["Tide Pool", "Prawn laksa", 30, 6],
  ["Fish Scale", "Mackerel sandwich", 24, 5], ["Open Secret", "Chilli oil wontons", 22, 4],
];
export const POPUPS: Record<IsleId, [string, string, number, number]> = {
  saltgate: ["Spare Oar", "Leek and potato soup", 15, 4], kilnhill: ["Hot Brick", "Clay pot rice", 18, 4],
  lantern: ["Extra Wick", "Tomato egg noodles", 16, 4], reedside: ["Short Straw", "Bean and corn stew", 15, 4],
  moonpier: ["Night Tide", "Fish ball soup", 17, 4], slipway: ["Dry Dock", "Onion flatbread", 13, 4],
};
const RIDERS = "Ira Zed Yui Noor Pax Manu Li Ada Mo Jin Esra Kofi Nila Ren Sami Fia Bea Remy Yara Ravi Bo Lila Omar An Davi Asha Sol Hadi Mina Teo Mei Paz Hugo Luz Tao Ivo Jo Ria Asa Max Rio Ana Dev Uma Leo Ines Kim Kit".split(" ");
const CUSTOMERS = "Nina Unai Amal Kim Isla Nur Tai Bina Imani Kai Arlo Lin Oscar Luna Vik Oona Malika Tia Ari Len Rose Mia June Emil Suri Ale Tom Gaia Eve Abdi Jay Mira Cleo Aya Nik".split(" ");
const STALLS_ON: PerIsle = { saltgate: 3, kilnhill: 3, lantern: 27, reedside: 2, moonpier: 4, slipway: 1 };

export const perIsle = (n: number): PerIsle => Object.fromEntries(ISLE_IDS.map((id) => [id, n])) as PerIsle;

export const makeRider = (i: number, hired = false, shiftEnds = EVENING_ENDS): Rider => ({
  key: `r${i}`, name: RIDERS[i % RIDERS.length]!, cell: DEPOT_CELLS[i % DEPOT_CELLS.length]!, base: "slipway",
  hired, shiftEnds, leg: null, carrying: [],
});

/** 6:00 pm: the lamps are lit, the riders wait on Slipway and nobody has ordered yet. */
export function newCity(seed = 17): CityState {
  const plots = ISLE_IDS.flatMap((id) => {
    const spots = STALL_PLOTS.filter((p) => p.isle === id);
    return Array.from({ length: STALLS_ON[id] }, (_, j) => spots[Math.floor((j * spots.length) / STALLS_ON[id])]!);
  });
  return {
    city: { minute: 0, cash: 2000, storm: null, seed, tally: { onTime: 0, late: 0, lost: 0, angry: 0, busy: 0, shift: 0 } },
    rules: { batch: 1, pick: "oldest", fee: perIsle(4), promise: perIsle(26), pausedUntil: perIsle(0), patience: perIsle(0) },
    riders: Array.from({ length: 36 }, (_, i) => makeRider(i)),
    orders: [],
    stalls: MENU.map(([name, dish, price, cookMin], i) => ({ key: plots[i]!.id, plot: plots[i]!.id, name, dish, price, cookMin, open: true, popup: false })),
    links: [
      ...(Object.keys(BRIDGES) as LinkId[]).map((key) => ({ key, open: true, hiredUntil: null })),
      ...(Object.keys(FERRIES) as LinkId[]).map((key) => ({ key, open: false, hiredUntil: null })),
    ],
  };
}

/** An order as the stall receives it. A stall cooks two dishes at a time, so a busy one is slower. */
export function makeOrder(state: Pick<CityState, "rules" | "orders">, o: { key: string; stall: Stall; home: string; minute: number; visitor?: boolean }): Order {
  const isle = HOME_BY_ID.get(o.home)!.isle;
  const ahead = state.orders.filter((x) => x.stall === o.stall.key && x.state === "cooking").length;
  return {
    key: o.key, stall: o.stall.key, home: o.home, dish: o.stall.dish, price: o.stall.price, tip: state.rules.fee[isle],
    placedAt: o.minute, promisedAt: o.minute + state.rules.promise[isle], readyAt: o.minute + o.stall.cookMin * (1 + Math.floor(ahead / 2)),
    state: "cooking", rider: null, doneAt: null, visitor: o.visitor ?? false,
    customer: o.visitor ? "You" : CUSTOMERS[Math.floor(chance(textNumber(o.key), 1) * CUSTOMERS.length)]!,
  };
}
