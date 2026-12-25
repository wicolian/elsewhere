export type Rgb = [number, number, number];
export const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;

export const PAPER = "#e9ecea";
/** The four plates that make the full colour print of reality. */
export const PLATES = { blue: "#2438a6", pink: "#ff4f9a", yellow: "#ffd400", teal: "#0a9a8f" };
/** One ink per world. Every one is dark enough to print a night. */
export const WORLD_INKS = [
  { name: "Pink", hex: "#f0358c" },
  { name: "Vermilion", hex: "#ee4a2a" },
  { name: "Ochre", hex: "#b97a06" },
  { name: "Green", hex: "#0a8f4e" },
  { name: "Teal", hex: "#027c86" },
  { name: "Blue", hex: "#2d57c9" },
  { name: "Violet", hex: "#7446b4" },
  { name: "Brown", hex: "#8a4a3c" },
] as const;
