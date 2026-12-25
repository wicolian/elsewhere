import mdx from "@mdx-js/rollup";
import rehypeShiki from "@shikijs/rehype";
import react from "@vitejs/plugin-react";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { defineConfig } from "vite";
import { engineToInstall } from "./build/engine.ts";
import { head } from "./build/head.ts";
import { fillPages } from "./src/docs/build/known.ts";
import { plainText } from "./src/docs/build/plain.ts";
import { nameOfSample, samples } from "./src/docs/build/samples.ts";
import { sections } from "./src/docs/build/sections.ts";
import { twoInks } from "./src/docs/inks.ts";

export default defineConfig({
  plugins: [
    fillPages(),
    // Code is coloured while the site is built, so no page carries a highlighter.
    {
      enforce: "pre",
      ...mdx({
        include: /\.mdx$/, // a README is read as text
        remarkPlugins: [remarkGfm, samples],
        rehypePlugins: [
          rehypeSlug,
          sections,
          [
            rehypeShiki,
            { theme: twoInks, langs: ["ts", "tsx", "sh", "diff"], parseMetaString: nameOfSample },
          ],
        ],
      }),
    },
    react({ include: /\.(mdx|tsx?)$/ }),
    plainText(),
    engineToInstall(),
    head(),
  ],
  // Hex names always hold a digit, and only then does the host keep a file in the browser for good.
  build: { rolldownOptions: { output: { hashCharacters: "hex" } } },
  server: {
    host: "127.0.0.1",
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.convex/**"] },
  },
});
