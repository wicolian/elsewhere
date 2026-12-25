import type { Block, Person, Shock, Thing } from "../types.ts";

/** "11:30" is 690. */
export const at = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours! * 60 + minutes!;
};

type ThingGiven = Pick<Thing, "key" | "title" | "place" | "where"> & { from: string; to: string } & Partial<
    Omit<Thing, "start" | "end">
  >;
export const thing = ({ from, to, ...given }: ThingGiven): Thing => ({
  start: at(from),
  end: at(to),
  doer: "you",
  with: [],
  weight: 1,
  firm: [],
  light: false,
  state: "on",
  stuck: null,
  ...given,
});

export const block = (
  key: string,
  who: string,
  from: string,
  until: string,
  where: string | null,
  why: string,
): Block => ({ key, who, from: at(from), until: at(until), where, why });

export const person = (
  key: string,
  name: string,
  role: Person["role"],
  side: Person["side"],
  ink: number,
): Person => ({ key, name, role, side, ink });

export const shock = (key: string, says: string, given: Partial<Shock>): Shock & { key: string } => ({
  key,
  says,
  blocks: [],
  add: [],
  move: [],
  stuck: [],
  travel: null,
  ...given,
});

export const move = (key: string, from: string, to: string) => ({ thing: key, start: at(from), end: at(to) });
