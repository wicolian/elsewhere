import type { Day } from "./types.ts";

type Asked = { to: string; asks: boolean; about: readonly string[]; state?: string };
/**
 * Whose yes a message still needs before it is true. "Vik will be home for you" is only so once Vik has said it, so whoever
 * hears of Vik waits for Vik. `to`: whom this message is for, null when they are not in the day.
 */
export const waitsFor = (
  day: Day,
  asked: readonly Asked[],
  { to, about }: { to: string | null; about: readonly string[] },
): string[] =>
  asked
    .filter((one) => one.asks && one.state !== "yes" && one.to !== to)
    .filter((one) =>
      day.things.some(
        ({ key, state, doer, whose, ride }) =>
          about.includes(key) &&
          one.about.includes(key) &&
          state === "on" &&
          ((doer === one.to && whose !== undefined) || ride === one.to),
      ),
    )
    .map((one) => one.to);
