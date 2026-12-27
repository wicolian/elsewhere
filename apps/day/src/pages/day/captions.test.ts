import { expect, test } from "vitest";
import { told } from "./captions";

const taxi = (goal: string) => ({ kind: "ride" as const, says: `You take a taxi to ${goal}.` });

test("whoever takes four taxis reads that once, and nothing else is lost", () => {
  const lunch = { kind: "moved" as const, says: "Lunch moves from 1 pm to 2 pm." };
  expect(told([taxi("the gym"), lunch])).toEqual(["You take a taxi to the gym.", lunch.says]);
  expect(told([taxi("the gym"), lunch, taxi("the salon")])).toEqual([
    "You take a taxi to the gym and to the salon.",
    lunch.says,
  ]);
  const back = { kind: "ride" as const, says: "You take a taxi from work to the salon." };
  expect(told([taxi("the gym"), back, taxi("lunch"), taxi("dinner")])).toEqual([
    "You take a taxi to all four places.",
  ]);
});
