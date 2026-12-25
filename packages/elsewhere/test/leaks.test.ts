import { describe, expect, test } from "vitest";
import { leaksIn } from "../cli/find-leaks.js";
import { plainMutations } from "../src/test.js";
import { modules } from "./setup.js";

const plain = `import { mutation, internalMutation as hidden, query } from "./_generated/server";\n`;

describe("a function is a leak when it", () => {
  test.each([
    [
      "writes",
      `${plain}export const a = mutation({ handler: async (ctx) => {\n  await ctx.db.insert("t", {});\n} });`,
      2,
      "writes with",
    ],
    [
      "writes under another name",
      `${plain}\nexport const a = hidden(async ({ db }, { id }) => db.delete(id));`,
      3,
      "writes with",
    ],
    [
      "writes in a deeper folder",
      `import { mutation } from "../../_generated/server.js";\nexport const a = mutation(async (ctx) => { await ctx.db.patch(x, {}) });`,
      2,
      "writes with",
    ],
    [
      "writes through the whole module",
      `import * as server from "./_generated/server";\nexport const a = server.mutation(async (ctx) => { await ctx.db.replace(x, {}) });`,
      2,
      "writes with",
    ],
    [
      "gives ctx to a helper",
      `${plain}export const a = mutation({ handler: (ctx, args) => save(ctx, args) });`,
      2,
      "hands ctx",
    ],
    [
      "has its handler elsewhere",
      `${plain}export const a = mutation({ args: {}, handler });`,
      2,
      "handler somewhere else",
    ],
    ["wraps the builder", `${plain}export const mine = customMutation(mutation, rules);`, 2, "passes on"],
    [
      "names the method in brackets",
      `${plain}export const a = mutation(async (ctx) => { await ctx.db["insert"]("t", {}); });`,
      2,
      "writes with",
    ],
    [
      "calls db something else",
      `${plain}export const a = mutation(async ({ db: tables }) => { await tables.insert("t", {}); });`,
      2,
      "writes with",
    ],
    [
      "calls ctx something else",
      `${plain}export const a = mutation(async (c, args) => { await save(c, args); });`,
      2,
      "hands ctx",
    ],
    [
      "gives ctx to a helper inside an object",
      `${plain}export const a = mutation(async (ctx) => { await save({ ctx, row }); });`,
      2,
      "hands ctx",
    ],
    ["hands the builder on", `export { mutation } from "./_generated/server";`, 1, "passes on"],
  ])("%s", (_, source, line, why) => {
    expect(leaksIn(source)).toEqual([{ line, why: expect.stringContaining(why) }]);
  });
});

describe("a function is no leak when it", () => {
  test.each([
    [
      "was switched over",
      `import { query } from "./_generated/server";\nimport { mutation } from "./elsewhere";\nexport const a = mutation(async (ctx) => ctx.db.insert("t", {}));`,
    ],
    [
      "only reads and schedules",
      `${plain}export const a = mutation({ args: {}, handler: async (ctx) => {\n  if (await ctx.db.query("t").first()) return;\n  await ctx.scheduler.runAfter(0, internal.b.c, {});\n} });`,
    ],
    [
      "only talks about writing",
      `${plain}export const a = mutation({ handler: async (ctx) => { // ctx.db.insert("t")\n  return "db.insert(" + \`\${ctx.db.query("t")} db.patch(\` + /db.delete\\(/.source;\n} });`,
    ],
    [
      "uses the worlds helpers",
      `${plain}export const a = mutation({ handler: (ctx, { id }) => worlds.merge(ctx, id) });`,
    ],
    [
      "says it is on purpose",
      `${plain}// elsewhere-ignore: a log nobody reads in a world\nexport const a = mutation(async (ctx) => ctx.db.insert("t", {}));`,
    ],
    [
      "is in a file that says all of it is on purpose",
      `// Mails.\n// elsewhere-ignore-file: a mail is never inside a world\n${plain}export const a = mutation(async (ctx) => ctx.db.insert("t", {}));\nexport const b = mutation(async (ctx) => ctx.db.delete(id));`,
    ],
    ["is a type", `import type { mutation } from "./_generated/server";\ntype A = typeof mutation;`],
  ])("%s", (_, source) => {
    expect(leaksIn(source)).toEqual([]);
  });
});

test("a mutation made with another builder is found by looking at the functions themselves", async () => {
  expect(await plainMutations(modules)).toEqual([
    "bench:clear",
    "bench:cost",
    "bench:fill",
    "bench:plainSetLoad",
    "lab:forgotten",
  ]);
});
