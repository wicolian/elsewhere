import { readFile } from "node:fs/promises";
import { format } from "prettier";
import type { Node } from "./tree.ts";

// Every TypeScript sample in the docs is part of a real file, so the typecheck covers it. A page names the file:
//
//   ```ts sample=convex/plans.ts show=keep
//   ```
//
// `sample` is a file in docs/samples, where `convex` is called `backend` so that nobody takes it for ours, `app` one of this app, `engine` one of convex-elsewhere. `show` picks parts of it, by
// the name of a `#region` or of whatever is declared there. A name that is gone stops the build.

const ROOTS = {
  sample: { folder: "../samples/", called: "" },
  app: { folder: "../../../", called: "apps/day/" },
  engine: { folder: "../../../../../packages/elsewhere/", called: "packages/elsewhere/" },
};
type Root = keyof typeof ROOTS;

/** Lines that fit next to the menu without scrolling. */
const WIDTH = 78;

export function samples() {
  return async (tree: Node) => {
    await Promise.all((tree.children ?? []).filter((node) => node.type === "code").map(fill));
  };
}

export async function fill(code: Node) {
  const named = source(code.meta);
  if (!named) {
    if (/^tsx?$/.test(code.lang ?? "")) throw new Error(`This sample is not from a file:\n${code.value}`);
    return;
  }
  const { root, file, show } = named;
  const all = await readFile(
    new URL(
      ROOTS[root].folder + (root === "sample" ? file.replace(/^convex\//, "backend/") : file),
      import.meta.url,
    ),
    "utf8",
  );
  const shown = show ? show.map((name) => part(all, name, file)).join("\n\n") : all;
  const pretty = await format(shown.replaceAll('"../backend/', '"../convex/'), {
    parser: "typescript",
    printWidth: WIDTH,
    trailingComma: "all",
  });
  code.value = pretty.trimEnd().split("\n").flatMap(wrap).join("\n");
}

/** Prettier leaves comments as long as they are. */
function wrap(line: string): string[] {
  if (line.length <= WIDTH) return [line];
  const [, indent, doc] = /^(\s*)\/\*\* (.+) \*\/$/.exec(line) ?? [];
  if (doc) return [`${indent}/**`, ...wrap(`${indent} * ${doc}`), `${indent} */`];
  const [, start, words] = /^(\s*(?:\/\/|\*) )(.+)$/.exec(line) ?? [];
  if (!start || !words) return [line];
  const lines = [start.trimEnd()];
  for (const word of words.split(" ")) {
    if (`${lines.at(-1)} ${word}`.length > WIDTH) lines.push(start.trimEnd());
    lines.push(`${lines.pop()} ${word}`);
  }
  return lines;
}

function source(meta: string | null | undefined) {
  const said = new Map((meta ?? "").split(" ").map((word) => word.split("=") as [string, string]));
  const root = (Object.keys(ROOTS) as Root[]).find((name) => said.has(name));
  return root && { root, file: said.get(root)!, show: said.get("show")?.split(",") };
}

/** What stands above a sample: the file it is from. */
export function nameOfSample(meta: string) {
  const named = source(meta);
  return named ? { "data-name": ROOTS[named.root].called + named.file } : {};
}

export function part(all: string, name: string, file: string): string {
  const lines = all.split("\n");
  const region = lines.findIndex((line) => line.trim() === `// #region ${name}`);
  if (region >= 0) {
    const end = lines.findIndex((line, i) => i > region && line.trim() === "// #endregion");
    return flush(lines.slice(region + 1, end));
  }
  const declares = new RegExp(`^(\\s*)(export )?(async )?(const|function|type|class) ${name}\\b`);
  const start = lines.findIndex((line) => declares.test(line));
  if (start < 0) throw new Error(`The docs show "${name}" of ${file}, and it is not there any more.`);
  const indent = declares.exec(lines[start]!)![1]!;
  const inside = (line = "") => line === "" || line.startsWith(`${indent} `) || /^\s*[)}\]]/.test(line);
  let end = start + 1;
  while (end < lines.length && inside(lines[end]) && !closesOuter(lines[end]!, indent)) end++;
  let from = start;
  while (/^\s*(\/\/|\/\*\*|\*)/.test(lines[from - 1] ?? "")) from--;
  return flush(lines.slice(from, end).filter((line) => !line.includes("elsewhere-ignore")));
}

const closesOuter = (line: string, indent: string) => line !== "" && !line.startsWith(indent);

function flush(lines: string[]): string {
  const depths = lines.filter(Boolean).map((line) => line.length - line.trimStart().length);
  const least = Math.min(...depths);
  return lines
    .map((line) => line.slice(least))
    .join("\n")
    .trim();
}
