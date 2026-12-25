import { textOf, type Node } from "./tree.ts";

/** One heading and the words under it. */
export type Section = { id: string; depth: number; title: string; words: string };

/** Gives every page an export `sections`: what "On this page" lists and what the find box looks through. */
export function sections() {
  return (tree: Node) => {
    const found: Section[] = [];
    for (const node of tree.children ?? []) {
      const depth = Number(/^h([1-3])$/.exec(node.tagName ?? "")?.[1]);
      if (depth) found.push({ id: String(node.properties?.id), depth, title: textOf(node), words: "" });
      else if (node.tagName !== "pre" && found.length) found.at(-1)!.words += ` ${textOf(node)}`;
    }
    for (const section of found) section.words = section.words.replace(/\s+/g, " ").trim();
    tree.children!.push(exported("sections", found));
  };
}

/** `export const name = JSON.parse("...")`, as the syntax tree that MDX wants. */
function exported(name: string, value: unknown): Node {
  const word = (name: string) => ({ type: "Identifier", name });
  const parsed = {
    type: "CallExpression",
    callee: { type: "MemberExpression", object: word("JSON"), property: word("parse") },
    arguments: [{ type: "Literal", value: JSON.stringify(value) }],
  };
  const made = { type: "VariableDeclarator", id: word(name), init: parsed };
  const declaration = { type: "VariableDeclaration", kind: "const", declarations: [made] };
  const body = [{ type: "ExportNamedDeclaration", specifiers: [], declaration }];
  return { type: "mdxjsEsm", value: "", data: { estree: { type: "Program", sourceType: "module", body } } };
}
