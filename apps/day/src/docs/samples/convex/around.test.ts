// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { plainMutations } from "convex-elsewhere/test";
import { expect, test } from "vitest";

test("every function that writes knows about worlds", async () => {
  expect(await plainMutations(import.meta.glob("./**/*.*s"))).toEqual([]);
});
