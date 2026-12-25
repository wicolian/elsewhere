import { readFile } from "node:fs/promises";
import type { Plugin } from "vite";
import { ENGINE_ADDRESS } from "../../../build/engine.ts";
import { REPOSITORY } from "../site.ts";
import { measured } from "./measured.ts";

const README = new URL("../../../../../packages/elsewhere/README.md", import.meta.url);

/**
 * Fills in what a page cannot know while it is written:
 *
 *   %engine%                           where npm finds the engine
 *   %ms Write one row, plain Convex%   the time in that line of the README's table
 *   %code%                             the repository, inside <WithCode>, which is left out while there is none to read
 */
export async function known(page: string) {
  const { here } = measured(await readFile(README, "utf8"));
  const took = (what: string) => {
    const line = here.find((line) => line.what === what);
    if (!line) throw new Error(`The docs quote "${what}", and the README has no such line.`);
    return line.ms.toFixed(1);
  };
  return page
    .replace(/^<WithCode>\s*([^]*?)\s*<\/WithCode>$/gm, REPOSITORY && "$1")
    .replaceAll("%code%", REPOSITORY)
    .replaceAll("%engine%", ENGINE_ADDRESS)
    .replace(/%ms (.+?)%/g, (_, what: string) => took(what));
}

/** Runs before Markdown is read, so headings, the find box and the plain text all see the filled page. */
export function fillPages(): Plugin {
  return {
    name: "docs-fill-pages",
    enforce: "pre",
    transform: async (code, id) => (id.endsWith(".mdx") ? { code: await known(code), map: null } : null),
  };
}
