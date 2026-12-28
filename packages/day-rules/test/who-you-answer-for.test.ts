import { expect, test } from "vitest";
import { answersFirst } from "../src/index.ts";

test("whoever looks after the child is answered for first, in whatever order the messages come", () => {
  const people = [
    { key: "jo", role: "adult" as const },
    { key: "maya", role: "adult" as const },
    { key: "leo", role: "child" as const },
  ];
  const things = [
    { key: "talk", doer: "maya", whose: "you", state: "on" as const, light: false, with: [] },
    { key: "care", doer: "jo", whose: "you", state: "on" as const, light: true, with: ["leo"] },
  ];
  const maya = { to: "maya", asks: true, about: ["talk"] },
    jo = { to: "jo", asks: true, about: ["care"] };
  expect(answersFirst({ people, things }, [maya, jo])?.to).toBe("jo");
  expect(answersFirst({ people, things }, [jo, maya])?.to).toBe("jo");
});
