/** As much of a Markdown or HTML tree as the plugins here look at. */
export type Node = {
  type: string;
  tagName?: string;
  lang?: string | null;
  meta?: string | null;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
  data?: unknown;
};

export const textOf = (node: Node): string =>
  node.type === "text" || node.type === "inlineCode"
    ? (node.value ?? "")
    : (node.children ?? []).map(textOf).join(BLOCKS.has(node.tagName ?? "") ? " " : "");

/** Their parts stand apart on the page, so their words do too. */
const BLOCKS = new Set(["table", "thead", "tbody", "tr", "ul", "ol", "dl", "blockquote"]);
