/** The colours of code: warm paper, dark text and a deeper green for literal values. */
export const twoInks = {
  name: "two-inks",
  type: "light" as const,
  colors: { "editor.background": "#eeefeb", "editor.foreground": "#222620" },
  settings: [
    { settings: { foreground: "#222620", background: "#eeefeb" } },
    { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: "#59605a" } },
    { scope: ["string", "constant.numeric", "constant.language"], settings: { foreground: "#076044" } },
    { scope: ["keyword", "storage", "entity.name.function"], settings: { fontStyle: "bold" } },
    { scope: ["markup.inserted"], settings: { foreground: "#076044", fontStyle: "bold" } },
    { scope: ["markup.deleted"], settings: { foreground: "#963409", fontStyle: "strikethrough" } },
  ],
};
