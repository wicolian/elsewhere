// When things of a weekend get in each other's way. The page uses this while something is dragged, and the server for everything
// that counts.
export type Person = "mia" | "dad" | "jo";
export const NAMES: Record<Person, string> = { mia: "Mia", dad: "Dad", jo: "Jo" };
export const DAY = 1440;
/** The first and the last hour something can begin. */
export const FIRST = 9,
  LAST = 20;

type Span = { at: number; minutes: number; off?: boolean };
export const meet = (a: Span, b: Span) =>
  !a.off && !b.off && a.at < b.at + b.minutes && b.at < a.at + a.minutes;

/** On the hour, on one of the two days, while people are awake. */
export const isHour = (at: number) =>
  Number.isInteger(at / 60) &&
  (at >= 0 && at < 2 * DAY) &&
  (at % DAY) / 60 >= FIRST &&
  (at % DAY) / 60 <= LAST;
export const at = (day: 0 | 1, hour: number) => day * DAY + hour * 60;
export const dayOf = (at: number) => (at >= DAY ? 1 : 0);
export const hourOf = (at: number) => (at % DAY) / 60;

/** Everybody in this weekend is made up. */
export const START: readonly { name: string; toy: string; who: Person[]; at: number; minutes: number }[] = [
  { name: "Football", toy: "park", who: ["mia", "dad"], at: at(0, 10), minutes: 120 },
  { name: "Haircut", toy: "salon", who: ["mia"], at: at(0, 14), minutes: 60 },
  { name: "Dinner", toy: "food", who: ["mia", "dad"], at: at(0, 19), minutes: 120 },
  { name: "Swim", toy: "pool", who: ["mia", "dad"], at: at(1, 11), minutes: 120 },
  { name: "Choir", toy: "stage", who: ["dad"], at: at(1, 19), minutes: 90 },
];
/** Five on Sunday is when everybody can. */
export const FIVE = at(1, 17);
