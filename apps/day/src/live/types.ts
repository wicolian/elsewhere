import type { Change, Day } from "day-rules";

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
  /** you may change it. A guest with a link can only look */
  mine: boolean;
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
  /** the copy it is made in. null in the browser version, which keeps its copies itself */
  world: string | null;
  /** still being worked on, and what is happening in it */
  doing: string | null;
  /** no day that works could be found this way */
  failed: boolean;
  /** 1 is the best, null while working */
  rank: number | null;
  /** who made it: a model, a model that the rules had to help, or the rules alone */
  by: "ai" | "helped" | "rules";
  /** what does not work in it yet */
  problems: string[];
  changes: Change[];
  letters: Letter[];
};

/** The plan and the real day changed the same thing. What each side says. */
export type Clash = { key: string; says: string; reality: string; world: string };
export type Settled = Record<string, "reality" | "world">;

/** Everything the screens need. One version talks to Convex, one runs in the browser with rules only. */
export type DayApp = {
  /** undefined while loading */
  state: DayState | undefined;
  plans: Plan[] | null;
  /** the day inside one plan's copy. Ask for it within `InCopy` */
  usePlanDay(plan: string): Day | undefined;
  useClashes(plan: string | null): Clash[];
  shock(key: string): void;
  tell(text: string): void;
  solve(): void;
  stop(): void;
  /** make a plan the real day. Says whether it happened */
  keep(plan: string, settled?: Settled): Promise<boolean>;
  /** pull one lever, in reality or in a plan's copy. Says why not when it cannot be done */
  pull(plan: string | null, name: string, args: Record<string, unknown>): Promise<string | null>;
  write(plan: string, to: string, text: string): void;
  restart(): void;
};
