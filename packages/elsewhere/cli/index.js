#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import { findLeaks } from "./find-leaks.js";

const [command, folder = functionsFolder()] = process.argv.slice(2);

if (command !== "check") {
  console.log(
    "Usage: npx convex-elsewhere check [folder]\n\nLists every function that writes behind the back of your open worlds.",
  );
  process.exit(command === undefined || command === "--help" ? 0 : 2);
}
if (!existsSync(folder)) {
  console.error(`There is no folder ${folder}. Run this where your convex folder is, or name it.`);
  process.exit(2);
}

const { files, leaks } = findLeaks(folder);
for (const { file, line, why } of leaks) console.log(`${relative(".", file)}:${line}  ${why}`);
if (leaks.length > 0) {
  console.log(`
Found ${leaks.length}. These use Convex's own builders, so open worlds would see what they write.
Import mutation and internalMutation from your elsewhere.ts instead. If one is meant to be like this, put this above it:
// elsewhere-ignore: the reason`);
  process.exit(1);
}
console.log(`Read ${files} files in ${folder}. No function writes around Elsewhere.`);

/** Where convex.json says the functions are. */
function functionsFolder() {
  return (existsSync("convex.json") && JSON.parse(readFileSync("convex.json", "utf8")).functions) || "convex";
}
