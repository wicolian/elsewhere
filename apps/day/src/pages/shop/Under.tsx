import { at } from "./at";
import type { ComponentProps } from "react";
import { Link } from "wouter";
import Code from "./Code.mdx";

/** The code that does it, taken from the files while the site is built. */
export const Under = () => (
  <section className={at("under")} id="code">
    <Code components={{ pre: Sample, a: Way }} />
  </section>
);

const Sample = ({ children, ...rest }: ComponentProps<"pre">) => (
  <figure>
    <figcaption>{(rest as { "data-name"?: string })["data-name"]}</figcaption>
    <pre {...rest} tabIndex={0}>
      {children}
    </pre>
  </figure>
);
const Way = ({ href = "", children }: ComponentProps<"a">) => (
  <Link href={href} className={at("go")}>
    {children}
  </Link>
);
