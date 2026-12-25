import type { Block, Day, Firm, Person, Thing } from "../src/index.ts";

/** The same number always gives the same day, so a failing day can be looked at again. */
export function dice(seed: number) {
  let state = seed + 1;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number) => Math.floor(next() * n);
  return { chance: (p: number) => next() < p, upTo, one: <T>(of: readonly T[]): T => of[upTo(of.length)]! };
}

export const PEOPLE: Person[] = [
  { key: "you", name: "You", role: "you", side: "home", ink: 0 },
  { key: "leo", name: "Leo", role: "child", side: "home", ink: 1 },
  { key: "jo", name: "Jo", role: "adult", side: "home", ink: 2 },
  { key: "maya", name: "Maya", role: "adult", side: "work", ink: 3 },
  { key: "clinic", name: "The clinic", role: "desk", side: "home", ink: 4 },
];
const PLACES = [
  ["home", "Home"],
  ["work", "Office"],
  ["school", "Leo's school"],
  ["food", "Noodle bar"],
  ["food", "Pizza place"],
  ["online", "Online"],
  ["airport", "Airport"],
] as const;
const TITLES = [
  "Team meeting",
  "Lunch",
  "Pick up Leo",
  "Look after Leo",
  "Coffee with Jo",
  "Swimming",
  "Buy milk",
  "Stand-up",
  "Party photos",
];

/** `step` is the grid the times are on. `sane` leaves out rows that no lever and no reader makes. */
export function someDay(seed: number, { things = 6, step = 5, hours = 10, sane = false } = {}): Day {
  const { chance, one, upTo } = dice(seed);
  const time = () => 540 + step * upTo((hours * 60) / step);
  const long = () => step * (1 + upTo(180 / step));
  const some = <T>(of: readonly T[], p: number) => of.filter(() => chance(p));
  const day: Day = {
    minute: sane ? 540 : time() - 60,
    travel: step * upTo(1 + 40 / step),
    wrong: null,
    people: PEOPLE,
    things: [],
    blocks: [],
  };
  for (let i = 0; i < 1 + upTo(things); i++) {
    const [place, where] = one(PLACES),
      start = time();
    const doer = chance(0.06)
      ? null
      : chance(0.05) && !sane
        ? one(["leo", "stranger"])
        : one(["you", "you", "you", "jo", "maya"]);
    day.things.push({
      key: `t${i}`,
      title: one(TITLES),
      place,
      where: chance(0.1) ? where.toUpperCase() : where,
      start,
      end: start + Math.max(step, 15, long()),
      doer,
      with: some(["you", "leo", "jo", "maya", "clinic"], 0.2).filter((p) => p !== doer),
      weight: one([1, 1, 2, 3] as const),
      firm: some<Firm>(["time", "who", "place", "today"], 0.35),
      light: chance(0.2),
      state: chance(0.9) ? "on" : one(["off", "later"] as const),
      stuck: chance(0.06) ? "It is closed." : null,
    } satisfies Thing);
  }
  for (let i = 0; i < upTo(4); i++) {
    const from = time();
    day.blocks.push({
      key: `b${i}`,
      who: one(["you", "leo", "jo", "maya"]),
      from,
      until: from + long(),
      where: one([null, "Home", "Office"]),
      why: "Something came up.",
    } satisfies Block);
  }
  return day;
}
