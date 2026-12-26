// What somebody asks of the plans is a wish, whoever read it. It never went wrong, so no plan can leave it unsolved.
import { SAMPLES, unsolved } from "day-rules";
import type { Wanted } from "day-rules";
import { expect, test } from "vitest";
import { byRules, hear, takeIn } from "./check";
import type { Found } from "./check";

const day = SAMPLES.find(({ key }) => key === "parent")!.day;
const notDad: Wanted = { kind: "spare", who: "dad" };
const ASKED: [string, Wanted][] = [
  ["Dad must not look after Leo", notDad],
  ["I don't want Dad to help at all", notDad],
  ["Nobody should bother Dad", notDad],
  ["Anybody but Dad", notDad],
  ["the lunch must not be moved", { kind: "keep", thing: "lunch", what: ["time", "who", "place", "today"] }],
  ["I don't want the pitch to be cancelled", { kind: "keep", thing: "pitch", what: ["today"] }],
];
const byModel = (wishes: Wanted[]): Found => ({
  ...{ people: [], things: [], busy: [], travel: null, shock: null, unsure: [] },
  ...(wishes.length ? { wishes } : {}),
});

test("what they ask is kept as a wish and is never a trouble, and what went wrong still is one", () => {
  for (const [text, wish] of ASKED)
    for (const found of [byRules(day, hear(day, text)).found, byModel([wish])]) {
      const after = takeIn(day, found, text).day;
      expect(unsolved(after), text).toEqual([]);
      expect(after.wishes, text).toEqual([expect.objectContaining(wish)]);
    }
  for (const text of ["Dad can't look after Leo", "the demo laptop is at the office"])
    for (const found of [byRules(day, hear(day, text)).found, byModel([])])
      expect(takeIn(day, found, text).day.troubles?.map(({ says }) => says)).toEqual([text]);
});
