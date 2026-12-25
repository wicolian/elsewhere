import type { HtmlTagDescriptor, Plugin } from "vite";
import { HEADLINE, PITCH, START } from "../src/pages/home/pitch.ts";

/**
 * Files the first page always needs, but that the browser would only find halfway: the letters, and the town's press. On a
 * slow line the press waits for the rest.
 */
const AHEAD = [
  { is: /^assets\/.*\.woff2$/, attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: true } },
  { is: /^assets\/press-.*\.js$/, attrs: { rel: "modulepreload", crossorigin: true, fetchpriority: "low" } },
];

/**
 * The top of the front page, as `Hero` lays it out, with room for its pictures. React replaces it, and until then the
 * link in it already works. Every address gets the same file, so on any other page it goes away before it is ever seen.
 */
const FIRST_WORDS = `<div class="page home">
      <header class="top"><a href="/" class="brand"><img src="/icon.svg" width="28" height="28" alt="" /> Elsewhere</a></header>
      <main><section class="hero">
        <h1><span>${HEADLINE[0]}</span> <span style="visibility: hidden">${HEADLINE[1]}</span></h1>
        <div class="pitch"><p>${PITCH}</p><div class="ways"><a href="${START.href}" class="go">${START.says}</a></div></div>
        <div class="town"></div><ol class="strip">${"<li></li>".repeat(8)}</ol>
      </section></main>
    </div>
    <script>if (location.pathname !== "/") document.getElementById("root").replaceChildren()</script>`;

/**
 * The first words of the body, and what goes in the head once the names of the built files are known: what to fetch
 * early, and the card for a shared link.
 */
export function head(): Plugin {
  return {
    name: "head",
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        const files = Object.keys(bundle ?? {});
        const early = AHEAD.flatMap(({ is, attrs }) =>
          files.filter((file) => is.test(file)).map((file) => link({ ...attrs, href: `/${file}` })),
        );
        // A card needs a full address. Convex serves the site next to the database it talks to.
        const site = process.env.VITE_CONVEX_URL?.replace(/\.convex\.cloud$/, ".convex.site");
        const card = site ? [meta("og:image", `${site}/card.jpg`), meta("og:url", site)] : [];
        return { html: html.replace("<!-- first words -->", FIRST_WORDS), tags: [...early, ...card] };
      },
    },
  };
}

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
