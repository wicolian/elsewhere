import type { HtmlTagDescriptor, Plugin } from "vite";

/** Files the first page always needs, but that the browser would only find halfway: the letters, and the town's press. */
const AHEAD = [
  { is: /^assets\/.*\.woff2$/, attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: true } },
  { is: /^assets\/press-.*\.js$/, attrs: { rel: "modulepreload", crossorigin: true } },
];

/** What goes in the head once the names of the built files are known: what to fetch early, and the card for a shared link. */
export function head(): Plugin {
  return {
    name: "head",
    transformIndexHtml: {
      order: "post",
      handler(_, { bundle }) {
        const files = Object.keys(bundle ?? {});
        const early = AHEAD.flatMap(({ is, attrs }) =>
          files.filter((file) => is.test(file)).map((file) => link({ ...attrs, href: `/${file}` })),
        );
        // A card needs a full address. Convex serves the site next to the database it talks to.
        const site = process.env.VITE_CONVEX_URL?.replace(/\.convex\.cloud$/, ".convex.site");
        const card = site ? [meta("og:image", `${site}/card.jpg`), meta("og:url", site)] : [];
        return [...early, ...card];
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
