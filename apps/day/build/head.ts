import { examples } from "./examples.ts";
import { fixes } from "./fixes.ts";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { HtmlTagDescriptor, Plugin } from "vite";
import { SITE } from "../src/docs/site.ts";
import { NEXT } from "../src/pages/home/pitch.ts";
import { First } from "../src/pages/weekend/First.tsx";

/** The front page as it is without any script. The dry run keeps the bar on top, and other pages begin with nothing. */
const FIRST_WORDS = `<div class="home weekend-page">
<header class="top"><a href="/" class="brand"><img src="/icon.svg" width="34" height="34" alt="">Elsewhere</a><span class="made">Made with Convex</span><nav><a href="/docs">How it works</a></nav></header>
<main>${renderToStaticMarkup(createElement(First))}<noscript><p class="weekend-lead"><a href="${NEXT.href.replace("&", "&amp;")}">${NEXT.says}</a></p></noscript></main></div>
<script>{const root=document.getElementById("root");if(/^\\/(engine\\/)?dry-run\\/?$/.test(location.pathname))root.querySelectorAll("main,.made").forEach((one)=>one.remove());else if(location.pathname!=="/")root.replaceChildren()}</script>`;

/** Latin text and the largest model are visible on the first frame. */
const AHEAD = [
  {
    is: /^assets\/dm-sans-latin-wght.*\.woff2$/,
    attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: true },
  },
];
/**
 * The first words of the body, and what goes in the head once the names of the built files are known: what to fetch
 * early, and the card for a shared link.
 */
export function head(): Plugin {
  return {
    name: "head",
    resolveId(id) {
      if (id === "virtual:examples") return "\0virtual:examples";
    },
    load(id) {
      if (id === "\0virtual:examples")
        return `export const { store, install, fixes } = ${JSON.stringify({ ...examples(), fixes: fixes() })};`;
    },
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        const files = Object.keys(bundle ?? {});
        const early = AHEAD.flatMap(({ is, attrs }) =>
          files.filter((file) => is.test(file)).map((file) => link({ ...attrs, href: `/${file}` })),
        );
        // A card needs a full address.
        const card = [meta("og:image", `${SITE}/card.jpg`), meta("og:url", SITE)];
        return {
          html: html.replace("<!-- first words -->", FIRST_WORDS),
          tags: [...early, ...firstPictures(), ...card],
        };
      },
    },
  };
}

/** Dad, and what stands on the first board. */
const firstPictures = () =>
  ["/talk/show-hello.webp", ...["food", "park", "salon", "pool"].map((toy) => `/toys/first/${toy}.webp`)].map(
    (href) => link({ rel: "preload", as: "image", href, fetchpriority: "high" }),
  );
const link = (attrs: HtmlTagDescriptor["attrs"]): HtmlTagDescriptor => ({
  tag: "link",
  attrs,
  injectTo: "head",
});
const meta = (property: string, content: string): HtmlTagDescriptor => ({
  tag: "meta",
  attrs: { property, content },
  injectTo: "head",
});
