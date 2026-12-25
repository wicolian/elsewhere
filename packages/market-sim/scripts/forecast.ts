// How far a dream sits from the evening that then really happens. Reality keeps its own demand seed, dreams use others.
// node packages/market-sim/scripts/forecast.ts [cities] [dreams]
import { newCity, onTimePct, pullLever, run } from "../src/index.ts";
import type { CityState, Stats } from "../src/index.ts";

const cities = Number(process.argv[2] ?? 30), dreams = Number(process.argv[3] ?? 5);
const plans: Record<string, (s: CityState) => CityState> = {
  "Do nothing": (s) => s,
  "Ferry, 6 riders, 2 per trip": (s) =>
    ([["hire_ferry", { ferry: "north", until: 285 }], ["call_in_riders", { count: 6, until: 285 }], ["set_batch", { size: 2 }]] as const)
      .reduce((at, [name, args]) => pullLever(at, name, args).state, s),
};
const middle = (xs: number[], share = 0.5) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * share)]!;
const measures: Record<string, (s: Stats) => number> = { "on time, points": onTimePct, coins: (s) => s.cash, angry: (s) => s.angry };

console.log("| Plan | Measure | One dream: typical miss | One dream: 9 in 10 within | Mean of dreams: typical miss | Lean |\n|---|---|---|---|---|---|");
for (const [plan, decide] of Object.entries(plans)) {
  const evenings = Array.from({ length: cities }, (_, c) => {
    const seed = 100 + c, start = decide(run(newCity(seed), { until: 138, seed }).state);
    return { real: run(start, { until: 300, seed }).stats, dreamt: Array.from({ length: dreams }, (_, d) => run(start, { until: 300, seed: 9000 + c * dreams + d }).stats) };
  });
  for (const [name, of] of Object.entries(measures)) {
    const one = evenings.flatMap((e) => e.dreamt.map((d) => Math.abs(of(d) - of(e.real))));
    const gap = evenings.map((e) => e.dreamt.reduce((n, d) => n + of(d), 0) / dreams - of(e.real));
    const f = (n: number) => n.toFixed(1);
    console.log(`| ${plan} | ${name} | ${f(middle(one))} | ${f(middle(one, 0.9))} | ${f(middle(gap.map(Math.abs)))} | ${f(gap.reduce((a, b) => a + b, 0) / cities)} |`);
  }
}
