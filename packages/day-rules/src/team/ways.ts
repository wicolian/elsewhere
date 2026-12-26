import type { TeamMeasure } from "./load.ts";

export const TEAM_WAYS = ["even", "few", "one", "clock", "home", "breath", "keep", "own"] as const;
export type TeamWay = (typeof TEAM_WAYS)[number];
export type TeamTemper = {
  key: TeamWay;
  name: string;
  /** What it is after, in one sentence. */
  says: string;
  /** Does a plan do what the name says? */
  keeps(m: TeamMeasure): boolean;
  /** Said instead of the name's promise when no plan could keep it. */
  untrue: string;
  /** What such a plan is called then. A name says what you get. */
  instead(m: TeamMeasure): string;
  /** Lower is better. */
  weigh(m: TeamMeasure): number;
};

const BROKEN = 1000,
  NAME_ONLY = 60;
/** What no team likes, whatever they are after. */
const DISLIKES = {
  asks: 1,
  tells: 0.3,
  taken: 1 / 120,
  heaviest: 1 / 60,
  fullest: 1 / 240,
  overtime: 1 / 60,
  moved: 1.2,
  gone: 2.5,
  shared: 1.5,
  extra: 2.5,
};
type Bend = Partial<typeof DISLIKES>;
const weigher =
  (bend: Bend, more: (m: TeamMeasure) => number = () => 0) =>
  (m: TeamMeasure): number => {
    const d = { ...DISLIKES, ...bend };
    return (
      m.problems * BROKEN +
      m.asks.length * d.asks +
      m.tells.length * d.tells +
      m.taken * d.taken +
      m.heaviest * d.heaviest +
      m.fullest * d.fullest +
      m.overtime * d.overtime +
      m.moved * d.moved +
      m.gone * d.gone +
      m.shared * d.shared +
      m.extra * d.extra +
      (m.keptBig ? 0 : 12) +
      Math.max(0, 15 - m.gap) / 10 +
      more(m)
    );
  };

const HOUR = 60;
const PEOPLE: Record<number, string> = { 2: "two", 3: "three", 4: "four", 5: "five", 6: "six" };
const WAYS: readonly TeamTemper[] = [
  {
    key: "even",
    name: "Share it out",
    says: "Everybody takes a little, so nobody takes a lot.",
    keeps: (m) => m.takers !== 1 || m.heaviest <= HOUR,
    untrue: "Nobody could share it today.",
    instead: () => "One person takes it all",
    weigh: weigher({ heaviest: 1 / 8, asks: 0.2, taken: 0, extra: 1.5 }),
  },
  {
    key: "few",
    name: "Ask the fewest people",
    says: "As few questions as possible.",
    keeps: () => true,
    untrue: "",
    instead: () => "Ask the fewest people",
    weigh: weigher({ asks: 14, tells: 5, gone: 1.5, extra: 6 }),
  },
  {
    key: "one",
    name: "One stand-in",
    says: "One person takes over, so everybody knows who to go to.",
    keeps: (m) => m.takers <= 1,
    untrue: "It is too much for one person.",
    instead: ({ takers }) => `Needs ${PEOPLE[takers] ?? takers} people`,
    weigh: weigher(
      { heaviest: 0, taken: 0, gone: 1.6, asks: 0.4, moved: 0.6, extra: 0.8 },
      (m) => Math.max(0, m.takers - 1) * 25,
    ),
  },
  {
    key: "clock",
    name: "Nothing moves",
    says: "Every hour stays as it was. Only the hands change.",
    keeps: (m) => m.moved === 0,
    untrue: "Something had to move.",
    instead: () => "As little moves as can be",
    weigh: weigher({ moved: 25, asks: 0.5, shared: 2.5 }),
  },
  {
    key: "home",
    name: "Home on time",
    says: "Nobody stays later than they would have.",
    keeps: (m) => m.overtime === 0,
    untrue: "Somebody has to stay longer.",
    instead: () => "Somebody stays longer",
    weigh: weigher({ overtime: 1 / 3, asks: 0.5, moved: 0.8 }),
  },
  {
    key: "breath",
    name: "Room to breathe",
    says: "Half an hour between things for whoever helps.",
    keeps: (m) => m.gap >= 30,
    untrue: "Somebody has less than half an hour in between.",
    instead: () => "A tight day",
    weigh: weigher({ gone: 1.2, extra: 1.8 }, (m) => Math.max(0, 45 - m.gap) / 3),
  },
  {
    key: "keep",
    name: "Nothing is called off",
    says: "All of it still happens today.",
    keeps: (m) => m.gone === 0,
    untrue: "Something has to wait for another day.",
    instead: () => "Something has to wait",
    weigh: weigher({ gone: 30, asks: 0.4, moved: 0.5 }),
  },
  {
    key: "own",
    name: "Do less today",
    says: "What can wait does, and people get on with their own day.",
    keeps: () => true,
    untrue: "",
    instead: () => "Do less today",
    weigh: weigher({ gone: 0.4, taken: 1 / 25, heaviest: 1 / 40, extra: 1.6, asks: 1.5 }),
  },
];
export const TEAM_TEMPERS: readonly TeamTemper[] = WAYS.map((one) => ({
  ...one,
  weigh: (m) => one.weigh(m) + (one.keeps(m) ? 0 : NAME_ONLY),
}));
export const teamTemper = (key: TeamWay): TeamTemper => TEAM_TEMPERS.find((one) => one.key === key)!;
