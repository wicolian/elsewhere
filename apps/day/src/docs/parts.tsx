import type { MDXComponents } from "mdx/types";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Link } from "wouter";

/** What Markdown turns into on these pages. */
export const parts: MDXComponents = {
  ...{ a: Anchor, h2: heading("h2"), h3: heading("h3"), pre: Code, table: Table },
  /** The one thing to do next, as a button. */
  Go: ({ to, children }: { to: string; children: ReactNode }) => (
    <Link href={to} className="go">
      {children}
    </Link>
  ),
};

function Anchor({ href = "", ...rest }: ComponentProps<"a">) {
  const isPage = href.startsWith("/") && !href.endsWith(".txt");
  return isPage ? <Link href={href} {...rest} /> : <a href={href} {...rest} />;
}

/** A heading links to itself, so its address can be copied. */
function heading(Tag: "h2" | "h3") {
  return ({ id, children }: ComponentProps<"h2">) => (
    <Tag id={id}>
      <a href={`#${id}`}>{children}</a>
    </Tag>
  );
}

function Code({ children, ...rest }: ComponentProps<"pre">) {
  const name = (rest as { "data-name"?: string })["data-name"];
  const code = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(after(code.current!.textContent!));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <figure className="code">
      <figcaption className={name ? undefined : "bare"}>
        {name && <span>{name}</span>}
        <button type="button" onClick={copy} aria-live="polite">
          {copied ? "Copied" : "Copy"}
        </button>
      </figcaption>
      <pre {...rest} ref={code} tabIndex={0} aria-label={name ?? "Code"}>
        {children}
      </pre>
    </figure>
  );
}

/** Of a change you want what is there afterwards, without the signs in front. */
function after(code: string) {
  if (!/^\+ /m.test(code)) return code;
  const lines = code.split("\n").filter((line) => !line.startsWith("- "));
  return lines.map((line) => line.slice(2)).join("\n");
}

function Table(props: ComponentProps<"table">) {
  return (
    <div className="table" role="region" aria-label="Table" tabIndex={0}>
      <table {...props} />
    </div>
  );
}
