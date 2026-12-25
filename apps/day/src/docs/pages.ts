import type { MDXContent } from "mdx/types";
import type { Section } from "./build/sections";
import { planned } from "./figures/PlannerNumbers";
import { LIST } from "./list";

type Written = { default: MDXContent; sections: Section[] };
export type Page = { path: string; name: string; Words: MDXContent; sections: Section[] };

const written = import.meta.glob<Written>("./pages/**/*.mdx", { eager: true });

export const GROUPS = Object.entries(LIST).map(([name, pages]) => ({
  name,
  pages: pages.map(([path, name, file]): Page => {
    const { default: Words, sections } = written[`./pages/${file}.mdx`]!;
    return { path, name, Words, sections: file === "numbers" ? [...sections, ...planned] : sections };
  }),
}));
/** In reading order. */
export const PAGES = GROUPS.flatMap(({ pages }) => pages);
