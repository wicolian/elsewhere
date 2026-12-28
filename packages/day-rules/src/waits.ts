import type { Day, Person, Thing } from "./types.ts";

type Asked = { to: string; asks: boolean; about: readonly string[]; state?: string };
/**
 * Whose yes a message still needs before it is true. "Vik will be home for you" is only so once Vik has said it, so whoever
 * hears of Vik waits for Vik. And nobody gives the table back before Jo has said yes to dinner at home. `to`: whom this
 * message is for, null when they are not in the day.
 */
export const waitsFor = (
  day: Day,
  asked: readonly Asked[],
  { to, about, asks }: { to: string | null; about: readonly string[]; asks?: boolean },
): string[] =>
  asked
    .filter((one) => one.asks && one.state !== "yes" && one.to !== to)
    .filter((one) =>
      day.things.some(
        ({ key, state, doer, whose, ride }) =>
          about.includes(key) &&
          one.about.includes(key) &&
          state === "on" &&
          ((doer === one.to && whose !== undefined) ||
            ride === one.to ||
            (asks === false && isDesk(day, to) && !isDesk(day, one.to))),
      ),
    )
    .map((one) => one.to);

/**
 * Whom you answer for first on a sample day. Whoever has to do something comes before whoever only has to agree: their no is
 * the one that breaks the day.
 */
export function answersFirst<One extends { to: string; asks: boolean; about: readonly string[] }>(
  { people, things }: { people: readonly Pick<Person, "key" | "role">[]; things: readonly Thinglike[] },
  letters: readonly One[],
): One | undefined {
  const open = letters.filter(
    ({ to, asks }) => asks && people.some(({ key, role }) => key === to && role === "adult"),
  );
  const does = ({ to, about }: One, isCare: boolean) =>
    things.some(
      ({ key, doer, state, whose }) =>
        state === "on" && doer === to && about.includes(key) && (!isCare || !!whose),
    );
  const small = new Set(people.filter(({ role }) => role === "child").map(({ key }) => key)),
    minds = ({ to, about }: One) =>
      things.some(
        ({ key, doer, state, light, with: others }) =>
          state === "on" &&
          doer === to &&
          about.includes(key) &&
          !!light &&
          others.some((who) => small.has(who)),
      );
  // The letters come in another order in a second round, where somebody has had one before. Whoever looks after a child is
  // first in both, so that the plan can say whom you answer for before it is kept.
  return (
    open.find(minds) ?? open.find((one) => does(one, true)) ?? open.find((one) => does(one, false)) ?? open[0]
  );
}
type Thinglike = Pick<Thing, "key" | "doer" | "state" | "whose" | "light" | "with">;

const isDesk = (day: Day, who: string | null) =>
  day.people.some(({ key, role }) => key === who && role === "desk");
