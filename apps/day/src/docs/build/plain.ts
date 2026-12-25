import { readFile } from "node:fs/promises";
import type { Plugin } from "vite";
import { LIST } from "../list.ts";
import { known } from "./known.ts";
import { fill, nameOfSample } from "./samples.ts";

const FILE = "docs/llms.txt";
const TOP = `# convex-elsewhere

> Live copies of a running Convex app. Your own functions run in one, and you merge it or throw it away.

These are the engine pages of the docs in one file.`;

/** The engine pages as one plain text, for whoever lets an agent read them. */
export function plainText(): Plugin {
  return {
    name: "docs-as-plain-text",
    configureServer({ middlewares }) {
      middlewares.use(`/${FILE}`, async (_, response) => {
        response.setHeader("content-type", "text/plain; charset=utf-8").end(await text());
      });
    },
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: FILE, source: await text() });
    },
  };
}

async function text() {
  const pages = LIST["For your app"].map(async ([path, , file]) => {
    const written = await readFile(new URL(`../pages/${file}.mdx`, import.meta.url), "utf8");
    const words = (await known(written))
      .replace(/^(import .+\n)+\n/, "")
      .replace(/^<\w+ \/>$/gm, `(There is a figure at ${path})`);
    return (await withSamples(words)).trim();
  });
  return `${[TOP, ...(await Promise.all(pages))].join("\n\n")}\n`;
}

async function withSamples(words: string) {
  const parts = words.split(/^```(tsx?) (.+)\n\n?```$/m);
  for (let i = 1; i < parts.length; i += 3) {
    const code = { type: "code", lang: parts[i], meta: parts[i + 1], value: "" };
    await fill(code);
    parts[i] = `\`\`\`${code.lang}\n// ${nameOfSample(code.meta!)["data-name"]}\n${code.value}\n\`\`\``;
    parts[i + 1] = "";
  }
  return parts.join("");
}
