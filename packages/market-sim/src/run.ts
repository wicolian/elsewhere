import { BRIDGES, cell, DEPOT_CELLS, HOMES, tileAt, WIDTH, xy } from "./map.ts";
import type { IsleId, LinkId } from "./map.ts";
import { HOME_BY_ID, ISLE_IDS, makeOrder, PLOT_BY_ID } from "./market.ts";
import { linkBetween, roads, stepsBetween } from "./paths.ts";
import { chance, textNumber } from "./random.ts";
import { COSTS, DEMAND, demandAt, feeAppeal, HURT, LAST_ORDERS, PACE, promiseAppeal, STORM_LASTS, STORYLINE } from "./tuning.ts";
import type { CityState, Leg, Link, Order, Rider, Stats, Storyline, Trace } from "./types.ts";

/** The city moves on a fixed grid, so one long run and many short ones give the same evening. */
export const TICK = 0.5;
/** Ticks in five minutes. */
const BLOCK = 10;

export type RunOptions = {
  until: number;
  /** Decides who orders what. Reality and dreams use different ones, so a dream is a forecast and not a peek. */
  seed: number;
  storyline?: Storyline;
  trace?: boolean;
};

const live = (o: Order) => o.state === "cooking" || o.state === "ready" || o.state === "onway";
const refundCost = (o: Order) => o.price * COSTS.stallShare;
const outOfPatience = (o: Order, t: number, patience: number) => t > o.promisedAt + HURT.angryAfter + patience;

/** The numbers so far. Orders cancelled by a lever count at once, even before the next run() books them. */
export function stats(s: CityState): Stats {
  const { minute, tally } = s.city;
  let { cash } = s.city, { lost, angry } = tally, waiting = 0;
  for (const o of s.orders) {
    if (live(o)) waiting++;
    else if (o.state === "lost" && o.doneAt === null) {
      lost++;
      cash -= refundCost(o);
      if (outOfPatience(o, minute, s.rules.patience[HOME_BY_ID.get(o.home)!.isle])) angry++;
    }
  }
  return {
    minute, done: tally.onTime + tally.late, onTime: tally.onTime, late: tally.late, lost, waiting, angry,
    cash: Math.round(cash), load: tally.shift ? Math.round((100 * tally.busy) / tally.shift) : 0,
  };
}
/** Of everyone whose order is settled, the percent fed on time. A cancelled order was not. */
export const onTimePct = (n: Pick<Stats, "onTime" | "done" | "lost">): number =>
  n.done + n.lost ? Math.round((1000 * n.onTime) / (n.done + n.lost)) / 10 : 100;

/** The bridge gives way now. The next run() turns the riders round. */
export function breakBridge(s: CityState): CityState {
  if (s.city.storm) return s;
  const from = s.city.minute;
  return {
    ...s,
    city: { ...s.city, storm: { from, until: from + STORM_LASTS, broke: "b" } },
    links: s.links.map((l) => (l.key === "b" ? { ...l, open: false } : l)),
  };
}

/** Lives the city forward. Never changes its input, and hands back the same object for every row that did not change. */
export function run(input: CityState, opts: RunOptions): { state: CityState; trace: Trace | null; stats: Stats } {
  const storyline = opts.storyline ?? STORYLINE;
  const from = input.city.minute;
  const until = Math.max(from, opts.until);
  const city = { ...input.city, tally: { ...input.city.tally } };
  const { rules } = input;
  const riders = input.riders.map((r) => ({ ...r }));
  const orders = input.orders.map((o) => ({ ...o }));
  const links = input.links.map((l) => ({ ...l }));
  const stalls = input.stalls.filter((s) => s.open);
  const doorOfStall = new Map(input.stalls.map((s) => [s.key, PLOT_BY_ID.get(s.plot)!.door]));
  const isleOfStall = new Map(input.stalls.map((s) => [s.key, PLOT_BY_ID.get(s.plot)!.isle]));
  const popups = stalls.filter((s) => s.popup).length;
  const state: CityState = { city, rules, riders, orders, stalls: input.stalls, links };

  // Oldest first, whatever order the rows were loaded in.
  let waiting = orders.filter(live).sort((a, b) => a.placedAt - b.placedAt || (a.key < b.key ? -1 : 1));
  const byKey = new Map(waiting.map((o) => [o.key, o]));
  /** Orders each rider has agreed to fetch and has not picked up yet, always in the order they were placed: a resumed run rebuilds it that way. */
  const toFetch = new Map<Rider, Order[]>(riders.map((r) => [r, waiting.filter((o) => o.rider === r.key && o.state !== "onway")]));
  let map = roads(links);

  // ---- the record of the evening ----
  const trace: Trace | null = opts.trace ? { from, until, legs: [], marks: [], curve: [] } : null;
  const lastLeg: number[] = [];
  const mark = (t: number, kind: Trace["marks"][number][1], at: number) => { trace?.marks.push([t, kind, at]); };
  const homeCell = (o: Order) => cell(HOME_BY_ID.get(o.home)!.x, HOME_BY_ID.get(o.home)!.y);
  const record = (r: Rider, i: number, fresh: boolean) => {
    if (!trace) return;
    const stops = r.leg?.stops ?? [{ cell: r.cell, at: from }];
    const row = [i, ...stops.flatMap((s) => [s.cell, Math.round(s.at * 10) / 10])];
    if (fresh) lastLeg[i] = trace.legs.push(row) - 1;
    else trace.legs[lastLeg[i]!] = row;
  };

  // ---- walking ----
  const pace = (parcels: number) =>
    PACE.tilesPerMinute * (city.storm && city.minute < city.storm.until ? PACE.inStorm : 1) * (1 - PACE.perExtraParcel * Math.max(0, parcels - 1));

  /** Every cell of the leg from `t` on, starting with the one the rider is about to reach. */
  const ahead = (leg: Leg, t: number): { cell: number; at: number }[] => {
    const cells: { cell: number; at: number }[] = [];
    for (let i = 1; i < leg.stops.length; i++) {
      const a = leg.stops[i - 1]!, b = leg.stops[i]!;
      if (b.at < t && i < leg.stops.length - 1) continue;
      const [ax, ay] = xy(a.cell), [bx, by] = xy(b.cell);
      const n = Math.abs(ax - bx) + Math.abs(ay - by);
      const step = ax === bx ? Math.sign(by - ay) * WIDTH : Math.sign(bx - ax);
      const lane = n > 0 && tileAt(...xy(a.cell + step)) !== undefined && (ax === bx || ay === by);
      if (!lane) cells.push(a, b);
      else for (let k = 0; k <= n; k++) cells.push({ cell: a.cell + step * k, at: a.at + ((b.at - a.at) * k) / n });
    }
    const first = cells.findIndex((c) => c.at >= t);
    return first < 0 ? [leg.stops.at(-1)!] : cells.slice(first);
  };
  /** The leg up to a point the rider has yet to pass. */
  const upTo = (leg: Leg, end: { cell: number; at: number }): Leg => ({ ...leg, stops: [...leg.stops.filter((s) => s.at < end.at), end] });

  const setOff = (i: number, to: number, why: Leg["why"], t: number) => {
    const r = riders[i]!;
    let start = { cell: r.cell, at: t };
    if (r.leg) {
      start = ahead(r.leg, t)[0]!;
      r.leg = upTo(r.leg, start);
      record(r, i, false);
    }
    const cells = mapKnownTo(start.cell, t).route(start.cell, to);
    r.cell = start.cell;
    r.leg = null;
    if (cells.length < 2) return;
    const speed = pace(r.carrying.length);
    const stops = [start];
    let at = start.at;
    for (let k = 1; k < cells.length; k++) {
      const steps = stepsBetween(cells[k - 1]!, cells[k]!);
      at += steps / speed;
      // A stop at every corner, and wherever the going gets harder or easier.
      const straightOn = k < cells.length - 1 && cells[k + 1]! - cells[k]! === cells[k]! - cells[k - 1]! && stepsBetween(cells[k]!, cells[k + 1]!) === steps;
      if (!straightOn) stops.push({ cell: cells[k]!, at });
    }
    r.leg = { stops, why };
    record(r, i, true);
    turnBack(r, i, t);
  };

  /** Word of a broken bridge takes a while to get round. Until then riders set off for it, unless they stand in front of it. */
  const mapKnownTo = (at: number, t: number) => {
    const { storm } = city;
    if (!storm || t >= storm.from + PACE.newsTravels || t >= storm.until || banksOf(storm.broke).includes(at)) return map;
    return roads(links.map((l) => (l.key === storm.broke ? { ...l, open: true } : l)));
  };

  /** Stops a rider short of a closed link. At a broken bridge they stand and stare for a while. */
  const turnBack = (r: Rider, i: number, t: number) => {
    const shut = (via: LinkId | undefined) => via !== undefined && !links.find((l) => l.key === via)!.open;
    if (!r.leg || r.leg.stops.at(-1)!.at <= t) return;
    const cells = ahead(r.leg, t);
    const here = cells[0]!;
    const deck = tileAt(...xy(here.cell))?.bridge;
    if (deck && shut(deck)) {
      // Caught on the bridge: run for the nearer end.
      const banks = banksOf(deck);
      if (banks.includes(r.leg.stops.at(-1)!.cell)) return;
      const bank = tilesApart(here.cell, banks[0]!) <= tilesApart(here.cell, banks[1]!) ? banks[0]! : banks[1]!;
      const leg = upTo(r.leg, here);
      r.leg = { ...leg, stops: [...leg.stops, { cell: bank, at: here.at + tilesApart(here.cell, bank) / pace(1) }] };
      return record(r, i, false);
    }
    const k = cells.findIndex((c, n) => n > 0 && c.cell !== cells[n - 1]!.cell && shut(linkBetween(cells[n - 1]!.cell, c.cell)));
    if (k < 0) return;
    const foot = cells[k - 1]!;
    r.leg = upTo(r.leg, foot);
    if (linkBetween(foot.cell, cells[k]!.cell)! in BRIDGES)
      r.leg.stops.push({ cell: foot.cell, at: foot.at + PACE.stuckAtLeast + PACE.stuckUpTo * chance(i, Math.floor(foot.at)) });
    record(r, i, false);
  };
  const turnAllBack = (t: number) => riders.forEach((r, i) => turnBack(r, i, t));

  // ---- orders ----
  const close = (o: Order, t: number, how: "done" | "lost") => {
    const patience = rules.patience[HOME_BY_ID.get(o.home)!.isle];
    const late = how === "done" && t > o.promisedAt;
    o.state = how;
    o.doneAt = t;
    if (how === "lost") {
      city.tally.lost++;
      city.cash -= refundCost(o);
    } else {
      city.tally[late ? "late" : "onTime"]++;
      city.cash += o.price * (1 - COSTS.stallShare) + o.tip - (late ? COSTS.lateCredit : 0);
    }
    if (outOfPatience(o, t, patience)) city.tally.angry++;
    byKey.delete(o.key);
    mark(t, how === "lost" ? "lost" : late ? "late" : "done", homeCell(o));
  };

  const takeOrders = (t: number, tick: number) => {
    if (t > LAST_ORDERS) return;
    const storm = city.storm !== null && t < city.storm.until;
    ISLE_IDS.forEach((isle, n) => {
      const homes = HOMES_ON[isle];
      // Hunger is steady: each five minutes bring about as many people as expected, at moments nobody can guess.
      const block = Math.floor(tick / BLOCK), expected = homes.length * demandAt((block + 0.5) * BLOCK * TICK) * BLOCK * TICK;
      const people = Math.floor(expected + chance(opts.seed, block, n, 99));
      // What the market offers decides whether each of them orders. A very good offer brings a friend.
      const appeal = (storm ? 1 : 1 / DEMAND.inStorm) * feeAppeal(rules.fee[isle]) * promiseAppeal(rules.promise[isle]) * (1 - HURT.newsPerMinute * rules.patience[isle]);
      for (let slot = 0; slot < people * 2; slot++) {
        const roll = (k: number) => chance(opts.seed, block, n, slot, k);
        if (Math.floor(roll(4) * BLOCK) !== tick - block * BLOCK) continue;
        if (roll(0) >= (slot < people ? appeal : appeal - 1)) continue;
        if (rules.pausedUntil[isle] > t) {
          city.cash -= COSTS.pausedCredit;
          if (roll(1) < HURT.angryWhenPaused) city.tally.angry++;
          continue;
        }
        const home = homes[Math.floor(roll(2) * homes.length)]!;
        const weights = stalls.map((s) => popularity(s.key) * (s.popup ? (isleOfStall.get(s.key) === isle ? PACE.popupPull : 0) : isleOfStall.get(s.key) === isle ? 2 : 1));
        let left = roll(3) * weights.reduce((a, b) => a + b, 0);
        const stall = stalls[Math.max(0, weights.findIndex((w) => (left -= w) < 0))]!;
        const o = makeOrder({ rules, orders: waiting }, { key: `o${tick}.${n}${slot}`, stall, home, minute: t });
        orders.push(o);
        waiting.push(o);
        byKey.set(o.key, o);
        mark(t, "placed", homeCell(o));
      }
    });
  };

  // ---- riders ----
  const nearest = (r: Rider, list: Order[], door: (o: Order) => number) =>
    list.reduce((best, o) => (map.distance(r.cell, door(o)) < map.distance(r.cell, door(best)) ? o : best));
  const stallDoor = (o: Order) => doorOfStall.get(o.stall)!;
  const homeDoor = (o: Order) => HOME_BY_ID.get(o.home)!.door;

  /** One thing at a time: pick up, hand over, or walk to the next door. */
  const work = (i: number, t: number) => {
    const r = riders[i]!;
    const fetch = toFetch.get(r)!;
    const here = fetch.find((o) => stallDoor(o) === r.cell && o.state === "ready");
    if (here) {
      here.state = "onway";
      r.carrying = [...r.carrying, here.key];
      fetch.splice(fetch.indexOf(here), 1);
    } else if (fetch.length) {
      const next = nearest(r, fetch, stallDoor);
      if (stallDoor(next) !== r.cell) setOff(i, stallDoor(next), "pickup", t);
    } else if (r.carrying.length) {
      const next = nearest(r, r.carrying.map((k) => byKey.get(k)!), homeDoor);
      if (homeDoor(next) !== r.cell) return setOff(i, homeDoor(next), "deliver", t);
      close(next, t, "done");
      r.carrying = r.carrying.filter((k) => k !== next.key);
    }
  };

  const take = (r: Rider, bag: Order[]) => {
    for (const o of bag) o.rider = r.key;
    toFetch.set(r, waiting.filter((o) => bag.includes(o)));
  };
  /** Extra lane tiles to bring `o` along with `first`. Infinity when they do not belong in one bag. */
  const detour = (first: Order, o: Order) => {
    if (HOME_BY_ID.get(o.home)!.isle !== HOME_BY_ID.get(first.home)!.isle) return Infinity;
    const stallGap = map.distance(stallDoor(o), stallDoor(first)), homeGap = map.distance(homeDoor(o), homeDoor(first));
    return stallGap <= PACE.batchStallGap && homeGap <= PACE.batchHomeGap ? stallGap + homeGap : Infinity;
  };

  const dispatch = (t: number) => {
    const free = riders.flatMap((r, i) => {
      if (r.shiftEnds <= t || r.carrying.length || toFetch.get(r)!.length || (r.leg && r.leg.why !== "move")) return [];
      return [{ i, r, at: r.leg ? ahead(r.leg, t)[0]!.cell : r.cell }];
    });
    const open = waiting.filter((o) => !o.rider && o.readyAt <= t + PACE.setOffEarly);
    if (rules.pick === "hot") open.sort((a, b) => b.readyAt - a.readyAt);
    const works = (base: IsleId, o: Order) => base === "slipway" || isleOfStall.get(o.stall) === base;

    // A rider still collecting takes a neighbour's dinner along, if there is room.
    if (rules.batch > 1) for (const o of [...open]) {
      let taker: Rider | null = null, least = Infinity;
      for (const [r, fetch] of toFetch) {
        if (!fetch.length || fetch.length + r.carrying.length >= rules.batch || !works(r.base, o)) continue;
        const more = detour(fetch[0]!, o);
        if (more < least) { taker = r; least = more; }
      }
      if (!taker) continue;
      take(taker, [...toFetch.get(taker)!, o]);
      open.splice(open.indexOf(o), 1);
    }

    while (free.length && open.length) {
      let best: { f: number; o: number } | null = null, bestCost = Infinity;
      const choices = rules.pick === "nearest" ? open.length : 1;
      for (let o = 0; o < choices; o++) {
        const order = open[o]!;
        const trip = rules.pick === "nearest" ? map.distance(homeDoor(order), stallDoor(order)) : 0;
        for (let f = 0; f < free.length; f++) {
          if (!works(free[f]!.r.base, order)) continue;
          const cost = map.distance(free[f]!.at, stallDoor(order)) + trip;
          if (cost < bestCost) { bestCost = cost; best = { f, o }; }
        }
      }
      if (!best) {
        if (rules.pick === "nearest") break;
        open.shift();
        continue;
      }
      const { r, i } = free.splice(best.f, 1)[0]!;
      const first = open.splice(best.o, 1)[0]!;
      const bag = [first];
      // Fill the bag with what lies on the way, even if it is still cooking.
      while (bag.length < rules.batch) {
        let extra: Order | null = null, least = Infinity;
        for (const o of waiting) if (!o.rider && !bag.includes(o) && works(r.base, o)) {
          const more = detour(first, o);
          if (more < least) { extra = o; least = more; }
        }
        if (!extra) break;
        bag.push(extra);
        if (open.includes(extra)) open.splice(open.indexOf(extra), 1);
      }
      take(r, bag);
      const door = stallDoor(nearest({ ...r, cell: r.leg ? ahead(r.leg, t)[0]!.cell : r.cell }, toFetch.get(r)!, stallDoor));
      setOff(i, door, "pickup", t);
    }

    // Nobody to feed: wait where the next order is likely to come from. After the shift, head home.
    for (const { r, i } of free) if (!r.leg) stage(r, i, t);
    riders.forEach((r, i) => { if (r.shiftEnds <= t && !r.leg && !r.carrying.length && !toFetch.get(r)!.length) goTo(i, DEPOT_CELLS[i % DEPOT_CELLS.length]!, t, 0); });
  };
  const goTo = (i: number, to: number, t: number, slack: number) => {
    const d = map.distance(riders[i]!.cell, to);
    if (d > slack && d < Infinity) setOff(i, to, "move", t);
  };
  const stage = (r: Rider, i: number, t: number) => {
    const spots = stalls.filter((s) => r.base === "slipway" || isleOfStall.get(s.key) === r.base);
    if (!spots.length) return;
    let left = chance(i, Math.floor(t / 40)) * spots.reduce((a, s) => a + popularity(s.key), 0);
    const spot = spots.find((s) => (left -= popularity(s.key)) < 0) ?? spots[0]!;
    goTo(i, doorOfStall.get(spot.key)!, t, 6);
  };

  // ---- the evening ----
  if (trace) {
    riders.forEach((r, i) => record(r, i, true));
    for (const l of links) if (l.open && l.hiredUntil !== null) mark(from, "ferry", FERRY_CELL[l.key as "north" | "south"]);
    trace.curve.push(stats(state));
  }
  turnAllBack(from);
  for (let tick = Math.floor(from / TICK) + 1; tick * TICK <= until; tick++) {
    const t = tick * TICK;
    city.minute = t;
    let changed = false;
    const setLink = (l: Link, open: boolean) => { l.open = open; changed = true; };
    if (!city.storm && storyline.stormAt !== null && t >= storyline.stormAt && t < storyline.stormAt + STORM_LASTS) {
      city.storm = { from: t, until: t + STORM_LASTS, broke: "b" };
      setLink(links.find((l) => l.key === "b")!, false);
    }
    if (city.storm && t >= city.storm.until) for (const l of links) if (l.key === city.storm.broke && !l.open) setLink(l, true);
    for (const l of links) if (l.hiredUntil !== null) {
      if (t > l.hiredUntil) { l.hiredUntil = null; setLink(l, false); }
      else city.cash -= COSTS.ferry[l.key as "north" | "south"] * TICK;
    }
    if (changed) {
      map = roads(links);
      turnAllBack(t);
      if (city.storm?.from === t) mark(t, "storm", cell(...BRIDGES.b.from));
    }

    if (t <= LAST_ORDERS) city.cash -= popups * COSTS.popup * TICK;
    for (const r of riders) if (r.shiftEnds >= t) {
      city.cash -= (r.hired ? COSTS.hiredRider : COSTS.rider) * TICK;
      city.tally.shift += TICK;
      if (r.carrying.length || toFetch.get(r)!.length) city.tally.busy += TICK;
    }

    takeOrders(t, tick);
    for (const o of orders) if (o.state === "lost" && o.doneAt === null) close(o, t, "lost");
    for (const o of waiting) {
      if (o.state === "cooking" && o.readyAt <= t) o.state = "ready";
      if (o.state === "ready" && t > o.promisedAt + HURT.givesUpAfter + rules.patience[HOME_BY_ID.get(o.home)!.isle]) {
        for (const list of toFetch.values()) if (list.includes(o)) list.splice(list.indexOf(o), 1);
        close(o, t, "lost");
      }
    }
    riders.forEach((r, i) => {
      if (r.leg && r.leg.stops.at(-1)!.at <= t) { r.cell = r.leg.stops.at(-1)!.cell; r.leg = null; }
      if (!r.leg) work(i, t);
    });
    waiting = waiting.filter(live);
    dispatch(t);
    if (trace && t % 5 === 0) trace.curve.push(stats(state));
  }
  city.minute = until;
  if (trace && trace.curve.at(-1)!.minute !== until) trace.curve.push(stats(state));

  const result: CityState = {
    ...state,
    riders: keepSame(input.riders, riders),
    orders: keepSame(input.orders, orders),
    links: keepSame(input.links, links),
  };
  return { state: result, trace, stats: stats(result) };
}

const HOMES_ON = Object.fromEntries(ISLE_IDS.map((id) => [id, HOMES.filter((h) => h.isle === id).map((h) => h.id)])) as Record<IsleId, string[]>;
const tilesApart = (a: number, b: number) => { const [ax, ay] = xy(a), [bx, by] = xy(b); return Math.abs(ax - bx) + Math.abs(ay - by); };
/** The lane tiles at both ends of a bridge. */
function banksOf(link: LinkId): number[] {
  if (!(link in BRIDGES)) return [];
  const { from: [x0, y0], to: [x1, y1] } = BRIDGES[link as keyof typeof BRIDGES];
  return x0 === x1 ? [cell(x0, y0 - 1), cell(x1, y1 + 1)] : [cell(x0 - 1, y0), cell(x1 + 1, y1)];
}
const FERRY_CELL = { north: cell(31, 16), south: cell(28, 28) };
const popular = new Map<string, number>();
function popularity(stall: string): number {
  let p = popular.get(stall);
  if (p === undefined) popular.set(stall, (p = 0.5 + chance(textNumber(stall), 5)));
  return p;
}
function keepSame<T extends object>(before: T[], after: T[]): T[] {
  return after.map((row, i) => {
    const old = before[i];
    return old && (Object.keys(row) as (keyof T)[]).every((k) => row[k] === old[k]) ? old : row;
  });
}
