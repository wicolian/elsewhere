import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { blank } from "./blank.js";

// Finds functions that write to the database through Convex's own builders. It reads text and not types, so it cannot
// follow a `ctx` into other code. When it sees one being handed over, it says so rather than stay quiet.

/** @typedef {{ file: string, line: number, why: string }} Leak */

/** Only a mutation can write, so only these builders matter. */
const BUILDERS = ["mutation", "internalMutation", "mutationGeneric", "internalMutationGeneric"];
const PLAIN = /(?:_generated\/server|^convex\/server)(?:\.js|\.ts)?$/;

/** The first parameter of a handler: `(ctx, args) =>`, `({ db }) =>`, `c =>`, `function (ctx)` or `handler(ctx) {`. */
const FIRST = "\\(\\s*(\\{[^}]*\\}|[\\w$]*)[^()]*\\)";
const HANDLER = new RegExp(
  `(?:\\bfunction\\s*\\w*|\\bhandler)\\s*${FIRST}|${FIRST}\\s*(?::[^=]*)?=>|([\\w$]+)\\s*=>`,
);
/** Our own helpers may have it. They keep the history themselves. */
const OURS = /\bworlds\s*\.\s*\w+\(\s*\w+/g;
/** Above one function, or once for a file in which nothing is ever inside a world. */
const IGNORE = /\/\/\s*elsewhere-ignore(?![-\w])/;
const IGNORE_FILE = /^\/\/\s*elsewhere-ignore-file\b/m;

/** @param {string} folder @returns {{ files: number, leaks: Leak[] }} */
export function findLeaks(folder) {
  const files = [...sourceFiles(folder)];
  return {
    files: files.length,
    leaks: files.flatMap((file) => leaksIn(readFileSync(file, "utf8")).map((leak) => ({ file, ...leak }))),
  };
}

/** @param {string} folder @returns {Generator<string>} */
function* sourceFiles(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      // A folder with a config of its own is another component. It writes to its own tables, not the app's.
      if (!["_generated", "node_modules"].includes(entry.name) && !existsSync(join(path, "convex.config.ts")))
        yield* sourceFiles(path);
    } else if (/\.[cm]?[jt]sx?$/.test(entry.name) && !/\.(?:test|spec|d)\.[cm]?[jt]sx?$/.test(entry.name))
      yield path;
  }
}

/** @param {string} source @returns {{ line: number, why: string }[]} */
export function leaksIn(source) {
  if (IGNORE_FILE.test(source)) return [];
  const code = blank(source);
  const lines = source.split("\n");
  const leaks = [];
  for (const { name, from } of plainBuilders(source, code)) {
    for (const use of code.matchAll(
      new RegExp(`(?<![\\w$.])${name.replace(/[$.]/g, "\\$&")}(?![\\w$])`, "g"),
    )) {
      const at = use.index;
      if (at < from) continue; // the import itself
      const why = whatIsWrong(code, at + name.length);
      const line = source.slice(0, at).split("\n").length;
      if (why && !lines.slice(Math.max(0, line - 2), line).some((text) => IGNORE.test(text)))
        leaks.push({ line, why });
    }
  }
  return leaks.sort((a, b) => a.line - b.line);
}

/** What the file calls Convex's own mutation builders, and where the import ends. @param {string} source @param {string} code */
function* plainBuilders(source, code) {
  for (const found of code.matchAll(/\b(import|export)\s+(?!type\b)([^;'"]*?)\s+from\s*(["'])/g)) {
    const start = found.index + found[0].length;
    const from = source.indexOf(found[3], start);
    if (!PLAIN.test(source.slice(start, from))) continue;
    const everything = /\*\s+as\s+([\w$]+)/.exec(found[2]);
    if (everything) for (const builder of BUILDERS) yield { name: `${everything[1]}.${builder}`, from };
    for (const part of /\{([^}]*)\}/.exec(found[2])?.[1].split(",") ?? []) {
      const [builder, name = builder] = part.trim().split(/\s+as\s+/);
      if (!BUILDERS.includes(builder)) continue;
      // Handing the builder on under this file's name is a leak wherever it is used, so point at this line.
      yield found[1] === "export" ? { name: builder, from: found.index } : { name, from };
    }
  }
}

/** @param {string} code @param {number} after where the builder's name ends */
function whatIsWrong(code, after) {
  const open = /^\s*(?:<[^(]*>)?\s*\(/.exec(code.slice(after));
  if (!open) return "passes on Convex's own mutation builder";
  const body = code.slice(after + open[0].length, closing(code, after + open[0].length));
  const handler = HANDLER.exec(body);
  const { ctx, db } = namesIn(handler?.[1] ?? handler?.[2] ?? handler?.[3]);
  // What is inside quotes is blank by now, so `db["insert"]` cannot be told from `db["query"]`. Both count.
  if (new RegExp(`\\b${db}\\s*(?:\\.\\s*(?:insert|patch|replace|delete)\\s*\\(|\\[)`).test(body))
    return "writes with Convex's own builder";
  if (!handler) return "has its handler somewhere else, so it may write";
  // Given to something else: `save(ctx, row)`, `save({ ctx })`, `{ ...ctx }`, `const db = ctx.db`.
  const handsOver = new RegExp(
    `(?:[({,=:]|\\.\\.\\.)\\s*(?:${ctx}\\s*\\.\\s*db|${ctx}|${db})\\s*(?=[,;)}\\n])(?!\\s*\\.)`,
  );
  const inside = body.slice(handler.index + handler[0].length).replaceAll(OURS, "");
  return handsOver.test(inside) ? "hands ctx to other code, which may write" : null;
}

/** What a handler calls its `ctx` and its `db`. @param {string | undefined} first its first parameter */
function namesIn(first = "") {
  const db = /[{,]\s*db\s*:\s*(\w+)/.exec(first)?.[1] ?? "db";
  return { ctx: /^\w+$/.test(first) ? first : "ctx", db };
}

/** The position of the bracket that closes the one just before `at`. @param {string} code @param {number} at */
function closing(code, at) {
  let depth = 1;
  for (let i = at; i < code.length; i++) {
    if (code[i] === "(") depth++;
    else if (code[i] === ")" && --depth === 0) return i;
  }
  return code.length;
}
