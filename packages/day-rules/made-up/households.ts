import type { Block, Person } from "../src/index.ts";
import type { Dice } from "./dice.ts";
import { OWN_LIFE, WITH_CHILD, WITH_FRIEND, WITH_PARENT, WITH_PARTNER } from "./ideas.ts";
import type { Idea } from "./ideas.ts";

type Busy = Pick<Block, "from" | "until" | "where"> & { why: string };
/** Somebody at home, and what may keep them busy. One of `busy` is picked. */
type Member = { part: string; name: string; role: "adult" | "child"; busy: (Busy | null)[] };
export type Household = { name: string; members: Member[]; ideas: Idea[] };

const at = (hour: number) => Math.round(hour * 60);
const busy = (from: number, until: number, where: string | null, why: string): Busy => ({
  from: at(from),
  until: at(until),
  where,
  why,
});

const JO: Member = {
  part: "partner",
  name: "Jo",
  role: "adult",
  busy: [
    null,
    busy(9, 17, "Jo's office", "Jo is at work until 5 pm."),
    busy(8.5, 12.5, "Jo's school", "Jo is teaching until 12:30."),
    busy(13, 21, "Hospital ward", "Jo has the late shift."),
  ],
};
const DAD: Member = {
  part: "parent",
  name: "Dad",
  role: "adult",
  busy: [
    null,
    busy(8.5, 10.5, "Physio", "Dad is at physio until 10:30."),
    busy(14, 16, "Chess club", "Dad plays chess until 4 pm."),
  ],
};
const GRAN: Member = {
  part: "parent",
  name: "Gran",
  role: "adult",
  busy: [busy(0, 24, "Home", "Gran lives with you and doesn't drive.")],
};
const SAM: Member = {
  part: "friend",
  name: "Sam",
  role: "adult",
  busy: [
    null,
    busy(14, 18, "Sam's shop", "Sam works in the afternoon."),
    busy(9, 11.5, "Sam's shop", "Sam works in the morning."),
  ],
};
const LEO: Member = { part: "child", name: "Leo", role: "child", busy: [null] };
const ELLA: Member = { part: "sister", name: "Ella", role: "child", busy: [null] };

export const HOUSEHOLDS: Household[] = [
  { name: "lives alone", members: [SAM, DAD], ideas: [...WITH_FRIEND, ...WITH_PARENT.slice(0, 2)] },
  { name: "lives with a partner", members: [JO, SAM], ideas: [...WITH_PARTNER, ...WITH_FRIEND] },
  {
    name: "has a partner and a child",
    members: [JO, LEO, DAD],
    ideas: [...WITH_CHILD, ...WITH_PARTNER, ...WITH_PARENT],
  },
  {
    name: "raises a child alone, with Gran at home",
    members: [LEO, GRAN, SAM],
    ideas: [...WITH_CHILD, ...WITH_FRIEND],
  },
  {
    name: "has a partner and two children",
    members: [JO, LEO, ELLA, DAD],
    ideas: [...WITH_CHILD, ...WITH_PARTNER],
  },
];

const WORKMATES: Record<string, string> = { boss: "Priya", mate: "Maya" };
const DESKS: Record<string, string> = {
  dentist: "The dentist",
  restaurant: "The restaurant",
  doctor: "The doctor",
};

export const nameOfPart = (home: Household, part: string): string =>
  home.members.find((m) => m.part === part)?.name ?? WORKMATES[part] ?? DESKS[part] ?? "You";

/** Everybody who has a part in the day, you first. */
export function peopleOf(home: Household, parts: ReadonlySet<string>): Person[] {
  const all: Omit<Person, "ink">[] = [
    { key: "you", name: "You", role: "you", side: "home" },
    ...home.members.map((m) => ({ key: m.part, name: m.name, role: m.role, side: "home" }) as const),
    ...Object.entries(WORKMATES)
      .filter(([part]) => parts.has(part))
      .map(([key, name]) => ({ key, name, role: "adult", side: "work" }) as const),
    ...Object.entries(DESKS)
      .filter(([part]) => parts.has(part))
      .map(([key, name]) => ({ key, name, role: "desk", side: "home" }) as const),
  ];
  return all.map((person, ink) => ({ ...person, ink: ink % 8 }));
}

export const blocksOf = (home: Household, dice: Dice): Block[] =>
  home.members.flatMap((m) => {
    const found = dice.one(m.busy);
    return found ? [{ key: `${m.part}-busy`, who: m.part, ...found }] : [];
  });
export const everydayOf = (home: Household): Idea[] => [...home.ideas, ...OWN_LIFE];
