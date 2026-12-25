import type { Change, Day, Measure } from "day-rules";

export type Letter = {
  /** key of the person it goes to */
  to: string;
  /** it needs a yes, and is not only news */
  asks: boolean;
  text: string;
  state: "held" | "sent" | "yes" | "no";
  /** what they wrote back */
  note: string | null;
  /** the page where they answer */
  link: string | null;
};

export type DayState = {
  id: string;
  day: Day;
  /** a sample day: its people are played by the app */
  sample: { key: string; name: string; says: string; shocks: { key: string; says: string }[] } | null;
  letters: Letter[];
  /** words are being turned into a day right now */
  reading: boolean;
};

export type Plan = {
  key: string;
  name: string;
  says: string;
  /** still being worked on, and what is happening in it */
  doing: string | null;
  /** 1 is the best, null while working */
  rank: number | null;
  /** plain rules finished it, not a model */
  byRules: boolean;
  measure: Measure | null;
  changes: Change[];
  letters: Letter[];
};

export type Clash = { key: string; says: string };

/** Everything the screens need. One version talks to Convex, one runs in the browser with rules only. */
export type DayApp = {
  /** undefined while loading, null when there is no such day */
  state: DayState | null | undefined;
  plans: Plan[] | null;
  /** the day inside one plan's copy */
  usePlanDay(plan: string | null): Day | undefined;
  useClashes(plan: string | null): Clash[];
  shock(key: string): void;
  tell(text: string): void;
  solve(): void;
  stop(): void;
  keep(plan: string): Promise<void>;
  /** pull one lever, in reality or in a plan's copy. Says why not when it cannot be done */
  pull(plan: string | null, name: string, args: Record<string, unknown>): Promise<string | null>;
  write(plan: string, to: string, text: string): void;
  restart(): void;
};
