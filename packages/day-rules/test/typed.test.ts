import { describe, expect, it } from "vitest";
import { DAYS, HELP, MORE } from "./typed/days.ts";
import { score } from "./typed/score.ts";

// Days the way people type them, and what each of them means. The answers were written down before the reader saw the words.
describe.each([["what people type", DAYS], ["what a second reader found", MORE], ["who could help", HELP]] as const)("%s", (_, days) => {
  it.each(days.map((typed) => [typed.who, typed] as const))("%s", (_, typed) => {
    expect(score(typed).misses, typed.text).toEqual([]);
  });
});
