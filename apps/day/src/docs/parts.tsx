import type { MDXComponents } from "mdx/types";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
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
  const [label, setLabel] = useState("Copy");
  const reset = useRef(0);
  useEffect(() => () => clearTimeout(reset.current), []);
  const copy = async () => {
    const node = code.current;
    if (!node) return;
    try {
      await navigator.clipboard.writeText(after(node.textContent ?? ""));
      setLabel("Copied");
    } catch {
      node.focus();
      window.getSelection()?.selectAllChildren(node);
      setLabel("Copy manually");
    }
    clearTimeout(reset.current);
    reset.current = window.setTimeout(() => setLabel("Copy"), 2200);
  };
  return (
    <figure className="code">
      <figcaption className={name ? undefined : "bare"}>
        <span>{name ?? "Code"}</span>
        <button type="button" onClick={copy} aria-live="polite">
          <svg
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <rect x="7" y="7" width="10" height="10" rx="2" />
            <path d="M4 13H3a1 1 0 0 1-1-1V4a2 2 0 0 1 2-2h8a1 1 0 0 1 1 1v1" />
          </svg>
          {label}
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
