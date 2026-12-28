// What a model writes, as a person would say it: an hour that can be asked for, and "ask your boss" in the middle of a sentence.
import type { Day, Minute } from "../types.ts";
import { clock, inside } from "../words.ts";
import { asTime, minuteOf, toldAgain } from "./friend.ts";
import type { Friend } from "./friend.ts";

type Plan = Friend["plans"][number];
const STEP = 5;

/** "10:18 am" becomes "10:20 am" wherever the plan says it. */
const saidAt = (text: string, was: Minute, now: Minute): string => {
  const hour = Math.floor(was / 60) % 12 || 12,
    minutes = String(was % 60).padStart(2, "0");
  return text.replace(
    new RegExp(`(?<![\\d:])0?${hour}[:.]${minutes}(?: ?[ap]\\.?m\\b)?(?!\\d)`, "gi"),
    clock(now),
  );
};

/**
 * Nobody asks for an interview at 10:18. What the plan gives a new hour begins at a round one, a few minutes later. An hour that
 * they wrote themselves stays: the train goes at 10:18.
 */
export function atRoundHours(day: Day, plan: Plan): Plan {
  const known = JSON.stringify(toldAgain(day));
  let made = plan;
  for (const { do: act, start } of plan.steps) {
    const at = minuteOf(start);
    if (at === null || at % STEP === 0 || !/^(?:move|new)$/i.test(act) || known.includes(asTime(at)))
      continue;
    const by = STEP - (at % STEP),
      say = (text: string) => saidAt(text, at, at + by);
    made = {
      ...{ ...made, says: say(made.says), open: say(made.open) },
      messages: made.messages.map((one) => ({ ...one, text: say(one.text) })),
      steps: made.steps.map((step) => {
        const isIt = step.start === start,
          end = minuteOf(step.end);
        return {
          ...{ ...step, says: say(step.says) },
          ...(isIt ? { start: asTime(at + by), end: end === null ? step.end : asTime(end + by) } : {}),
        };
      }),
    };
  }
  return made;
}

const escaped = (name: string) => name.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "Ask Your boss to move it": the name is only written big where a sentence begins. */
export const midSentence = (day: Day, text: string): string =>
  day.people
    .filter(({ name }) => inside(name) !== name)
    .reduce(
      (said, { name }) =>
        said.replaceAll(new RegExp(`(?<=[\\p{L}\\d,;] )${escaped(name)}\\b`, "gu"), inside(name)),
      text,
    );
