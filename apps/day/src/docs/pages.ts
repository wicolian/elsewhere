import type { MDXContent } from "mdx/types";
import type { Section } from "./build/sections";
import { planned } from "./figures/PlannerNumbers";

type Written = { default: MDXContent; sections: Section[] };
export type Page = { path: string; name: string; Words: MDXContent; sections: Section[] };

const written = import.meta.glob<Written>("./pages/**/*.mdx", { eager: true });

const LIST: Record<string, [path: string, name: string, file: string][]> = {
  "For your day": [
    ["/docs", "Start here", "start"],
    ["/docs/your-day", "Your day", "your-day"],
    ["/docs/still-works", "What still works means", "still-works"],
  ],
  "For your app": [
    ["/docs/engine", "Your first world", "engine/first-world"],
    ["/docs/engine/agents", "A world for an agent", "engine/agents"],
    ["/docs/engine/react", "Worlds on the screen", "engine/react"],
    ["/docs/engine/api", "Every function", "engine/api"],
    ["/docs/engine/how-it-works", "How it works", "engine/how-it-works"],
    ["/docs/engine/limits", "Limits", "engine/limits"],
  ],
  "About Elsewhere": [
    ["/docs/numbers", "What we measured", "numbers"],
    ["/docs/built-with", "Built with", "built-with"],
    ["/docs/judges", "For the judges", "judges"],
  ],
};

export const GROUPS = Object.entries(LIST).map(([name, pages]) => ({
  name,
  pages: pages.map(([path, name, file]): Page => {
    const { default: Words, sections } = written[`./pages/${file}.mdx`]!;
    return { path, name, Words, sections: file === "numbers" ? [...sections, ...planned] : sections };
  }),
}));
/** In reading order. */
export const PAGES = GROUPS.flatMap(({ pages }) => pages);
