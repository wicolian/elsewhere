/** The colours of code: the same two inks as everything else. What you type is blue, names and words are pink. */
export const twoInks = {
  name: "two-inks",
  type: "light" as const,
  colors: { "editor.background": "#f6f7f5", "editor.foreground": "#1d2a78" },
  settings: [
    { settings: { foreground: "#1d2a78", background: "#f6f7f5" } },
    { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: "#5f688f" } },
    { scope: ["string", "constant.numeric", "constant.language"], settings: { foreground: "#b31a5b" } },
    { scope: ["keyword", "storage", "entity.name.function"], settings: { fontStyle: "bold" } },
    { scope: ["markup.inserted"], settings: { foreground: "#b31a5b", fontStyle: "bold" } },
    { scope: ["markup.deleted"], settings: { foreground: "#5f688f", fontStyle: "strikethrough" } },
  ],
};
