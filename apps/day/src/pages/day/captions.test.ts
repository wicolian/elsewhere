import { expect, test } from "vitest";
import { isSaid, told } from "./captions";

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

test("does not say below the headline what the headline has just said, unless there is an hour in it that is new", () => {
  const headline = "Your neighbour lets the plumber in at 2 pm while you do the interview";
  expect(isSaid("Your neighbour lets the plumber in at 2 pm.", headline)).toBe(true);
  expect(isSaid("Your neighbour lets the plumber in at 3 pm.", headline)).toBe(false);
  expect(isSaid("Pick up Sam from school by taxi.", headline)).toBe(false);
});
