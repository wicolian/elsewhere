import type { Link, Order, Rider, Rules, Stall, Stats, Storm, Trace } from "market-sim";

export type CityView = {
  id: string; minute: number; realAt: number; awake: boolean; cash: number; storm: Storm | null;
  riders: Rider[]; orders: Order[]; stalls: Stall[]; links: Link[]; rules: Rules; stats: Stats; curve: Stats[];
  notes: { at: number; text: string }[]; messages: { at: number; to: string; home: string; text: string }[];
};
export type Best = { onTimePct: number; cash: number; angry: number; lost: number; minute: number };
export type AgentView = {
  index: number; name: string; temper: string; world: string; state: "looking" | "acting" | "dreaming" | "done" | "failed";
  doing: string; dreams: number; trace: string | null; best: Best | null; plan: string[]; rank: number | null;
};
export type AskView = {
  id: string; question: string; state: "thinking" | "ready" | "kept" | "stopped"; mode: "ai" | "scripted"; note: string | null;
  dreams: number; agents: AgentView[];
  /** the evening if nobody does anything: how it ends, and how it gets there */ baseline: Stats | null; nothing: Stats[];
};
export type TraceView = { agent: number; dream: number; trace: Trace; links: Link[]; stats: Stats };
export type Clash = { key: string; sentence: string; reality: string; world: string };
export type Review = {
  sentences: { text: string; kind: string }[]; held: { label: string; count: number; kind: string }[]; clashes: Clash[];
  counts: { added: number; changed: number; removed: number; held: number }; zeroCopied: { rowsInCity: number; rowsCopied: number; rowsChanged: number };
};
export type Track = { predicted: Stats[]; actual: Stats[]; keptAt: number };

/** What the screens need from a city. */
export type Market = {
  city: CityView | null; ask: AskView | null; track: Track | null;
  useTrace: (id: string | null) => TraceView | null;
  useReview: (world: string | null) => Review | null;
  start: (question: string) => void;
  /** true when the plan is real */ keep: (world: string, settle: Record<string, "reality" | "world">) => Promise<boolean>;
  clear: () => void;
  breakBridge: () => void;
  order: (home: string) => void;
  /** leave this evening for a new one of your own */ again: () => void;
  owner: boolean;
  /** a sentence to show, for example when the market said no */ notice: string | null;
};
export const clock = (minute: number) => { const m = Math.max(0, Math.floor(minute)), h = 6 + Math.floor(m / 60); return `${h}:${String(m % 60).padStart(2, "0")} pm`; };
/** What the big button asks. The page tells this one as a rescue, and any other question in its own words. */
export const SAVE_TONIGHT = "The bridge is out. How do we save tonight?";
export const coins = (n: number) => Math.round(n).toLocaleString("en-US");
