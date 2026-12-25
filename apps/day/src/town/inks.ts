export type Rgb = [number, number, number];
/** How much of each plate: blue, pink, yellow, teal. Nothing in the town has a colour of its own, only ink. */
export type Ink = [blue: number, pink: number, yellow: number, teal: number];

export const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;

export const PAPER = "#e9ecea";
/** The four plates of a full colour print. Reality is printed with all of them. */
export const PLATES = { blue: "#2438a6", pink: "#ff4f9a", yellow: "#ffd400", teal: "#0a9a8f" };

/** One ink per copy. Every one is dark enough to print a night and to read as a word on paper. */
export const COPY_INKS = [
  "#c8206a",
  "#c4361c",
  "#926003",
  "#087a41",
  "#02757f",
  "#2d57c9",
  "#7446b4",
  "#8a4a3c",
];

/** What people wear. You are always the first. */
export const COATS: Ink[] = [
  [0, 1, 0.15, 0],
  [0, 0.1, 1, 0],
  [0, 0, 0.1, 1],
  [0, 0.75, 0.95, 0],
  [0.75, 0.3, 0, 0],
  [0, 0, 0.9, 0.85],
  [0.35, 0.7, 0, 0],
  [0.55, 0.45, 0.6, 0],
];
export const COAT_HEX = [
  "#e0357f",
  "#b48600",
  "#0a8078",
  "#d8441f",
  "#3a46a8",
  "#3f8a2c",
  "#8f3f9c",
  "#6d4a5a",
];
