// Runs the whole story in the browser on the real simulator, with no backend. For design work only.
import { useEffect, useMemo, useRef, useState } from "react";
import { MIN_PER_REAL_MS, breakBridge, makeRider, newCity, onTimePct, run, stats, type CityState, type Stats, type Trace } from "market-sim";
import type { AgentView, AskView, CityView, Market, Review, Track, TraceView } from "./types";

type Tweak = { say: string; do: (s: CityState) => CityState };
const ferry = (key: "north" | "south", name: string): Tweak => ({ say: `Hire the ${name} until 11:00 pm`, do: (s) => ({ ...s, links: s.links.map((l) => (l.key === key ? { ...l, open: true, hiredUntil: 300 } : l)) }) });
const riders = (n: number): Tweak => ({ say: `Call in ${n} extra riders`, do: (s) => ({ ...s, riders: [...s.riders, ...Array.from({ length: n }, (_, i) => makeRider(s.riders.length + i, true))] }) });
const batch = (n: 2 | 3): Tweak => ({ say: `Let each rider carry ${n} orders`, do: (s) => ({ ...s, rules: { ...s.rules, batch: n } }) });
const promise = (n: number): Tweak => ({ say: `Promise Kilnhill ${n} minutes, not 26`, do: (s) => ({ ...s, rules: { ...s.rules, promise: { ...s.rules.promise, kilnhill: n } } }) });
const fee = (n: number): Tweak => ({ say: `Charge ${n} coins to deliver to Kilnhill`, do: (s) => ({ ...s, rules: { ...s.rules, fee: { ...s.rules.fee, kilnhill: n } } }) });
const pause: Tweak = { say: "Stop taking Kilnhill orders until 9:00 pm", do: (s) => ({ ...s, rules: { ...s.rules, pausedUntil: { ...s.rules.pausedUntil, kilnhill: 180 } } }) };
const CAST: { name: string; temper: string; tweaks: Tweak[] }[] = [
  { name: "Ines", temper: "Keeps every promise", tweaks: [ferry("north", "Kiln Ferry"), riders(6), batch(2)] },
  { name: "Bao", temper: "Watches the money", tweaks: [batch(3), fee(9)] },
  { name: "Tomas", temper: "Looks after riders", tweaks: [riders(8), promise(40)] },
  { name: "Noor", temper: "Thinks street by street", tweaks: [ferry("north", "Kiln Ferry"), batch(3)] },
  { name: "Kesi", temper: "Tells people the truth", tweaks: [promise(45), batch(2)] },
  { name: "Elio", temper: "Goes big", tweaks: [ferry("north", "Kiln Ferry"), ferry("south", "Pier Ferry"), riders(12), batch(2)] },
  { name: "Maren", temper: "Changes as little as possible", tweaks: [batch(2)] },
  { name: "Ravi", temper: "Cuts losses early", tweaks: [pause, batch(2)] },
];
const best = (s: Stats) => ({ onTimePct: Math.round(onTimePct(s)), cash: s.cash, angry: s.angry, lost: s.lost, minute: s.minute });
const PACE = Number(new URLSearchParams(location.search).get("fast") ?? 1);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms / PACE));

export function useStandIn(): Market {
  const [state, setState] = useState<{ s: CityState; realAt: number; curve: Stats[] }>(() => { const r = run(newCity(), { until: 104, seed: 5, trace: true }); return { s: r.state, realAt: Date.now(), curve: r.trace!.curve }; });
  const [ask, setAsk] = useState<AskView | null>(null), [track, setTrack] = useState<Track | null>(null);
  const [sent, setSent] = useState<CityView["messages"]>([]);
  const live = useRef(state); live.current = state; const traces = useRef(new Map<string, TraceView>()), plans = useRef(new Map<string, { state: CityState; curve: Stats[]; tweaks: Tweak[]; base: Stats[] }>());

  useEffect(() => { const t = setInterval(() => setState((p) => { const r = run(p.s, { until: p.s.city.minute + 1, seed: 5, trace: true }); return { s: r.state, realAt: Date.now(), curve: r.state.city.minute % 5 < 1 ? [...p.curve, r.stats] : p.curve }; }), 1 / MIN_PER_REAL_MS); return () => clearInterval(t); }, []);
  useEffect(() => { if (track) setTrack((t) => t && { ...t, actual: state.curve.filter((c) => c.minute >= t.keptAt) }); }, [state.curve]); // eslint-disable-line

  const city = useMemo<CityView>(() => ({ id: "standin", minute: state.s.city.minute, realAt: state.realAt, awake: true, cash: state.s.city.cash, storm: state.s.city.storm, riders: state.s.riders,
    orders: state.s.orders, stalls: state.s.stalls, links: state.s.links, rules: state.s.rules, stats: stats(state.s), curve: state.curve, notes: [], messages: sent }), [state, sent]);

  return {
    city, ask, track, owner: true, notice: null, order: () => {}, again: () => location.reload(),
    useTrace: (id) => (id ? traces.current.get(id) ?? null : null),
    useReview: (world) => { const p = world ? plans.current.get(world) : null; const v: Review | null = p ? { sentences: p.tweaks.map((t) => ({ text: t.say, kind: "rule" })), held: [{ kind: "text", count: 23, label: "Text 23 customers on Kilnhill: your food is coming by boat" }], clashes: [],
      counts: { added: 6, changed: 9, removed: 0, held: 23 }, zeroCopied: { rowsInCity: live.current.s.orders.length + live.current.s.riders.length + 50, rowsCopied: 0, rowsChanged: 15 } } : null; return v; },
    async start(question) {
      const now = live.current.s, base = run(now, { until: 300, seed: 99, trace: true });
      let agents: AgentView[] = CAST.map((c, i) => ({ index: i, name: c.name, temper: c.temper, world: `w${i}`, state: "looking", doing: "Looking round the market", dreams: 0, trace: null, best: null, plan: [], rank: null }));
      const push = () => setAsk({ id: "a", question, state: agents.every((a) => a.state === "done") ? "ready" : "thinking", mode: "scripted", note: null, dreams: agents.reduce((n, a) => n + a.dreams, 0), baseline: base.stats, nothing: base.trace!.curve, agents });
      const edit = (i: number, p: Partial<AgentView>) => { agents = agents.map((a) => (a.index === i ? { ...a, ...p } : a)); push(); }; push();
      await Promise.all(CAST.map(async (c, i) => {
        await wait(1500 + i * 260); let s = now;
        for (let d = 0; d < c.tweaks.length; d++) {
          s = c.tweaks[d]!.do(s); edit(i, { state: "acting", doing: c.tweaks[d]!.say, plan: c.tweaks.slice(0, d + 1).map((t) => t.say) }); await wait(1300 + Math.random() * 700);
          const r = run(s, { until: 300, seed: 99, trace: true }), id = `w${i}d${d}`; traces.current.set(id, { agent: i, dream: d + 1, trace: r.trace as Trace, links: s.links, stats: r.stats });
          plans.current.set(`w${i}`, { state: s, curve: r.trace!.curve, tweaks: c.tweaks, base: base.trace!.curve }); edit(i, { state: "dreaming", doing: "Living the evening", dreams: d + 1, trace: id, best: best(r.stats) }); await wait(4200);
        }
        edit(i, { state: "done", doing: "Ready" });
      }));
      const order = [...agents].sort((a, b) => b.best!.onTimePct - a.best!.onTimePct); agents = agents.map((a) => ({ ...a, rank: order.indexOf(a) + 1 })); push();
    },
    async keep(world) {
      const i = Number(world.slice(1)), p = plans.current.get(world)!; let s = live.current.s; for (const t of CAST[i]!.tweaks) s = t.do(s);
      setState((o) => ({ ...o, s })); setTrack({ predicted: p.curve, actual: [], keptAt: s.city.minute });
      setTimeout(() => setSent(s.orders.filter((o) => o.state !== "done" && o.state !== "lost").slice(0, 30).map((o) => ({ at: s.city.minute, to: o.customer, home: o.home, text: "Sorry, about 15 minutes late tonight." }))), 1_800);
      return true;
    },
    clear: () => setAsk(null),
    async breakBridge() { setState((p) => ({ ...p, s: breakBridge(p.s) })); },
  };
}
