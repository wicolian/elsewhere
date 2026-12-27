import { examples } from "./examples.ts";
import { fixes } from "./fixes.ts";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fileURLToPath } from "node:url";
import { runnerImport, type HtmlTagDescriptor, type Plugin } from "vite";
import { MORE } from "../convex/weekend/lines.ts";
import { SITE } from "../src/docs/site.ts";
import { NEXT } from "../src/pages/home/pitch.ts";

/** The front page as it is without any script. The dry run keeps the bar on top, and other pages begin with nothing. */
const firstWords = (first: string) => `<div class="home weekend-page">
<header class="top"><a href="/" class="brand"><img src="/icon.svg" width="34" height="34" alt="">Elsewhere</a><span class="made">Made with Convex</span><nav><a href="/docs">How it works</a></nav></header>
<main>${first}<noscript><p class="weekend-lead"><a href="${NEXT.href.replace("&", "&amp;")}">${NEXT.says}</a></p></noscript></main></div>
<script>{const root=document.getElementById("root");if(/^\\/(engine\\/)?dry-run\\/?$/.test(location.pathname))root.querySelectorAll("main,.made").forEach((one)=>one.remove());else if(location.pathname!=="/")root.replaceChildren()}</script>`;

const FIRST = fileURLToPath(new URL("../src/pages/weekend/First.tsx", import.meta.url));
/** The site's own components, drawn once. Vite reads them the way it reads the rest of the site. */
async function drawFirst(): Promise<string> {
  const { module } = await runnerImport<typeof import("../src/pages/weekend/First")>(FIRST);
  return renderToStaticMarkup(createElement(module.First));
}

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
      if (id === "virtual:examples" || id === "virtual:filmed") return `\0${id}`;
    },
    load(id) {
      if (id === "\0virtual:filmed") return `export const filmed = ${JSON.stringify(filmed())};`;
      if (id === "\0virtual:examples")
        return `export const { store, install, fixes } = ${JSON.stringify({ ...examples(), fixes: fixes() })};`;
    },
    writeBundle({ dir }) {
      const page = readFileSync(join(dir!, "index.html"), "utf8");
      writeFileSync(join(dir!, "toy.html"), toyPage(page));
    },
    transformIndexHtml: {
      order: "post",
      async handler(html, { bundle }) {
        const files = Object.keys(bundle ?? {});
        const early = AHEAD.flatMap(({ is, attrs }) =>
          files.filter((file) => is.test(file)).map((file) => link({ ...attrs, href: `/${file}` })),
        );
        // A card needs a full address.
        const card = [meta("og:image", `${SITE}/card.jpg`), meta("og:url", SITE)];
        return {
          html: html.replace("<!-- first words -->", firstWords(await drawFirst())),
          tags: [...early, ...firstPictures(), ...card],
        };
      },
    },
  };
}

/** What a chat shows of a link to a toy. It is the same page, only with a card of its own: a chat runs no script. */
function toyPage(html: string): string {
  const say = (page: string, [was, is]: [RegExp, string]) => {
    if (!was.test(page)) throw new Error(`The page has no ${was} for the card of a toy`);
    return page.replace(was, is);
  };
  const says = "Tap yes or no, and it passes that on.";
  return (
    [
      [/(property="og:title" content=")[^"]*/, "$1A toy has a question for you"],
      [/(property="og:description"\s+content=")[^"]*/, `$1${says}`],
      [/(name="description"\s+content=")[^"]*/, `$1${says}`],
      [/card\.jpg/, "toy-card.jpg"],
      [/(property="og:url" content=")[^"]*/, `$1${SITE}/toy.html`],
      [/<title>[^<]*/, "<title>A toy has a question for you"],
      // The pictures of the front page.
      [/<link rel="preload" as="image"[^>]*>\s*/g, ""],
    ] satisfies [RegExp, string][]
  ).reduce(say, html);
}

/** Which of the lines in `MORE` have a clip by now. Without one his voice is made when somebody wants to hear it. */
const filmed = () =>
  Object.keys(MORE).filter((line) =>
    existsSync(fileURLToPath(new URL(`../public/talk/show-${line}.mp4`, import.meta.url))),
  );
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
