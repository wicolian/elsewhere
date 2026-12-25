// The plan and the real day changed the same thing. Said the way a person would, with what each side says.
import type { Clash } from "convex-elsewhere";
import { clock, nameThing } from "day-rules";

const STATE = { on: "still on", off: "dropped", later: "left for another day" };
const FIELDS: Record<string, { what: string; show: (value: never) => string }> = {
  start: { what: "The time of", show: clock },
  end: { what: "The end of", show: clock },
  doer: {
    what: "Who does",
    show: (who: string | null) => (who === null ? "nobody yet" : who === "you" ? "you" : "somebody else"),
  },
  with: {
    what: "Who is in",
    show: (all: string[]) => (all.length === 1 ? "one other person" : `${all.length} other people`),
  },
  place: { what: "The place of", show: (place: string) => place },
  where: { what: "The place of", show: (where: string) => where },
  state: { what: "What becomes of", show: (state: keyof typeof STATE) => STATE[state] },
  stuck: { what: "What stands in the way of", show: (why: string | null) => why ?? "nothing" },
};

/**
 * Elsewhere asks about every number that both sides changed, because two people who take one from ten leave eight. Here a
 * number is a time, and when both sides moved something to three o'clock there is nothing to ask.
 */
export const sameTime = ({ reality, world }: Clash) => reality === world;

export type ToldClash = { key: string; says: string; reality: string; world: string };

/** `row` is the real row, when there still is one. */
export function tellClash({ key, field, why, reality, world }: Clash, row: unknown): ToldClash {
  const { title, name } = (row ?? {}) as { title?: string; name?: string };
  const told = FIELDS[field ?? ""];
  if (why !== "both-changed" || !told)
    return {
      key,
      says: `${title ?? name ?? "Something in this plan"} has changed in your day too. Which one counts?`,
      reality: why === "removed-in-reality" ? "gone" : "as it is now",
      world: why === "removed-in-world" ? "gone" : "as in the plan",
    };
  return {
    key,
    says: `${told.what} ${title ? nameThing({ title }) : "something"} has changed in your day too. Which one counts?`,
    reality: told.show(reality as never),
    world: told.show(world as never),
  };
}
