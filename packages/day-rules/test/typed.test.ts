import { describe, expect, it } from "vitest";
import { DAYS, HELP, MORE, NEWS } from "./typed/days.ts";
import { score } from "./typed/score.ts";
import { SAID_LATER } from "./typed/news.ts";
import { NOT_YET, UNSEEN, UNSEEN_AGAIN, UNSEEN_LAST } from "./typed/unseen.ts";

// Days the way people type them, and what each of them means. The answers were written down before the reader saw the words.
describe.each([
  ["what people type", DAYS],
  ["what a second reader found", MORE],
  ["who could help", HELP],
  ["a new time for it, and a time that is a part of the day", NEWS],
] as const)("%s", (_, days) => {
  it.each(days.map((typed) => [typed.who, typed] as const))("%s", (_, typed) => {
    expect(score(typed).misses, typed.text).toEqual([]);
  });
});

// Days nobody tuned it for. A question is fine there. Making something up is not.
it.each(
  [...UNSEEN, ...UNSEEN_AGAIN, ...UNSEEN_LAST, ...SAID_LATER]
    .filter((typed) => !(typed.who in NOT_YET))
    .map((typed) => [typed.who, typed] as const),
)("never seen before: %s", (_, typed) => {
  const { verdict, misses } = score(typed);
  expect(verdict === "wrong" ? misses : [], typed.text).toEqual([]);
});
