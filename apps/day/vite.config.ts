import mdx from "@mdx-js/rollup";
import rehypeShiki from "@shikijs/rehype";
import react from "@vitejs/plugin-react";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { defineConfig } from "vite";
import { twoInks } from "./src/docs/inks";

export default defineConfig({
  plugins: [
    // Code is coloured while the site is built, so no page carries a highlighter.
    {
      enforce: "pre",
      ...mdx({
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
          rehypeSlug,
          [rehypeShiki, { theme: twoInks, langs: ["ts", "tsx", "sh", "json", "diff"] }],
        ],
      }),
    },
    react({ include: /\.(mdx|tsx?)$/ }),
  ],
  server: {
    host: "127.0.0.1",
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.convex/**"] },
  },
});
