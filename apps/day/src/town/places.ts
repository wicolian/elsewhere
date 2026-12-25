import type { PlaceKind } from "day-rules";
import type { Ink } from "./inks";
import type { Kit } from "./kit";

/**
 * One building per kind of place. You should know it from across the street, so most carry one thing far too big:
 * a cup, a fork, a barbell, a cake. Each is about two units wide and looks towards +z.
 */

const PAPER: Ink = [0, 0.02, 0.05, 0];
const PEACH: Ink = [0, 0.2, 0.26, 0];
const LEMON: Ink = [0, 0.06, 0.62, 0];
const MINT: Ink = [0, 0, 0.12, 0.34];
const ROSE: Ink = [0, 0.42, 0.08, 0];
const PINK: Ink = [0, 0.95, 0.12, 0];
const RED: Ink = [0, 0.95, 0.75, 0];
const ORANGE: Ink = [0, 0.55, 1, 0];
const YELLOW: Ink = [0, 0.08, 1, 0];
const GREEN: Ink = [0, 0, 0.85, 0.8];
const TEAL: Ink = [0, 0, 0.08, 1];
const NAVY: Ink = [0.88, 0.2, 0, 0.2];
const LILAC: Ink = [0.28, 0.4, 0, 0];
const GLOW: Ink = [0, 0.12, 0.9, 0];

const tree = (k: Kit, x: number, z: number, size = 1) => {
  k.put("box", [x, 0, z], [0.1 * size, 0.4 * size, 0.1 * size], NAVY);
  k.put("ball", [x, 0.26 * size, z], [0.7 * size, 0.85 * size, 0.7 * size], GREEN, "leaves", { seed: x + z });
};

const awning = (k: Kit, width: number, height: number, front: number, ink: Ink) =>
  k.put("box", [0, height, front + 0.2], [width, 0.07, 0.62], ink, "stripes", { tilt: 0.42 });

const flag = (k: Kit, x: number, height: number, z: number, ink: Ink) => {
  k.put("box", [x, 0, z], [0.05, height, 0.05], NAVY);
  k.put("box", [x + 0.23, height - 0.3, z], [0.42, 0.27, 0.03], ink);
};

const car = (k: Kit, x: number, z: number, ink: Ink) => {
  k.put("box", [x, 0.1, z], [0.86, 0.24, 0.42], ink);
  k.put("box", [x - 0.04, 0.34, z], [0.46, 0.2, 0.36], MINT, "glass");
  for (const side of [-0.26, 0.26])
    k.put("drum", [x + side, 0.12, z + 0.2], [0.22, 0.08, 0.22], NAVY, "plain", { tilt: Math.PI / 2 });
};

const PLACES: Record<PlaceKind, (k: Kit) => void> = {
  home(k: Kit) {
    k.put("box", [0, 0, 0], [1.4, 0.92, 1.1], PEACH, "walls", { seed: 0.3 });
    k.put("gable", [0, 0.92, 0], [1.62, 0.72, 1.3], RED, "tiles");
    k.put("box", [0.42, 1.2, -0.2], [0.18, 0.55, 0.18], ORANGE);
    k.put("box", [0, 0, 0.56], [0.3, 0.55, 0.05], TEAL);
    tree(k, 0.98, 0.35, 0.8);
  },
  work(k: Kit) {
    k.put("box", [-0.2, 0, -0.1], [1.05, 2.35, 0.95], TEAL, "glass", { seed: 0.1 });
    k.put("box", [0.62, 0, 0.05], [0.85, 1.15, 0.9], MINT, "glass", { seed: 0.7 });
    k.put("box", [-0.2, 2.35, -0.1], [1.15, 0.09, 1.05], NAVY);
    k.put("box", [-0.45, 2.44, -0.1], [0.05, 0.5, 0.05], NAVY);
    k.put("box", [-0.2, 0, 0.39], [0.36, 0.42, 0.06], YELLOW, "light");
  },
  school(k: Kit) {
    k.put("box", [0, 0, -0.1], [2.15, 0.85, 0.9], LEMON, "walls", { seed: 0.5 });
    k.put("box", [0, 0.85, -0.1], [2.25, 0.08, 1], ORANGE);
    k.put("box", [0, 0, 0], [0.72, 1.35, 1], ORANGE);
    k.put("hip", [0, 1.35, 0], [0.92, 0.6, 1.16], TEAL, "tiles");
    k.put("drum", [0, 1.02, 0.46], [0.4, 0.08, 0.4], PAPER, "light", { tilt: Math.PI / 2 });
    k.put("box", [0, 1.02, 0.56], [0.04, 0.15, 0.03], NAVY);
    k.put("box", [0.05, 1.01, 0.56], [0.13, 0.04, 0.03], NAVY);
    k.put("box", [0, 0, 0.51], [0.32, 0.46, 0.04], NAVY);
    flag(k, -0.92, 1.75, 0.5, PINK);
  },
  clinic(k: Kit) {
    k.put("box", [0, 0, 0], [1.55, 1.05, 1], PAPER, "walls", { seed: 0.9 });
    k.put("box", [0, 1.05, 0], [1.66, 0.09, 1.1], MINT);
    k.put("box", [0, 1.14, 0], [0.32, 0.98, 0.26], PINK);
    k.put("box", [0, 1.47, 0], [0.98, 0.32, 0.26], PINK);
    k.put("box", [0, 0, 0.51], [0.42, 0.5, 0.04], TEAL);
  },
  food(k: Kit) {
    k.put("box", [0, 0, -0.1], [1.6, 0.85, 1], ROSE, "walls", { seed: 0.2 });
    k.put("box", [0, 0.85, -0.1], [1.7, 0.08, 1.1], NAVY);
    awning(k, 1.6, 0.6, 0.4, RED);
    k.put("box", [-0.32, 0.93, 0], [0.11, 0.75, 0.09], YELLOW);
    k.put("box", [-0.32, 1.62, 0], [0.4, 0.09, 0.09], YELLOW);
    for (const x of [-0.48, -0.32, -0.16]) k.put("box", [x, 1.68, 0], [0.075, 0.38, 0.09], YELLOW);
    k.put("box", [0.36, 0.93, 0], [0.11, 0.6, 0.09], YELLOW);
    k.put("box", [0.4, 1.5, 0], [0.2, 0.56, 0.07], YELLOW);
    for (const x of [-0.55, 0.55]) k.put("drum", [x, 0, 0.95], [0.34, 0.26, 0.34], PAPER);
  },
  cafe(k: Kit) {
    k.put("box", [0, 0, -0.1], [1.3, 0.72, 0.95], MINT, "walls", { seed: 0.6 });
    awning(k, 1.3, 0.52, 0.38, ORANGE);
    k.put("drum", [0, 0.72, -0.1], [1.05, 0.06, 1.05], PAPER);
    k.put("drum", [0, 0.78, -0.1], [0.78, 0.6, 0.78], PINK);
    k.put("drum", [0, 1.36, -0.1], [0.64, 0.04, 0.64], [0.5, 0.6, 0.8, 0]);
    k.put("box", [0.5, 0.92, -0.1], [0.24, 0.32, 0.1], PINK);
    for (const [x, y] of [
      [-0.12, 1.6],
      [0.1, 1.82],
      [-0.04, 2.05],
    ] as const)
      k.put("ball", [x, y, -0.1], [0.17, 0.2, 0.17], PAPER, "light");
  },
  shop(k: Kit) {
    k.put("box", [0, 0, -0.1], [1.75, 0.85, 1], LEMON, "walls", { seed: 0.8 });
    awning(k, 1.75, 0.62, 0.4, TEAL);
    k.put("box", [0, 0.85, -0.1], [0.85, 0.78, 0.42], GREEN);
    k.put("box", [-0.2, 1.63, -0.1], [0.06, 0.24, 0.06], NAVY);
    k.put("box", [0.2, 1.63, -0.1], [0.06, 0.24, 0.06], NAVY);
    k.put("box", [0, 1.83, -0.1], [0.46, 0.06, 0.06], NAVY);
    for (const [x, ink] of [
      [-0.6, RED],
      [-0.3, ORANGE],
      [0.3, GREEN],
      [0.6, YELLOW],
    ] as const) {
      k.put("box", [x, 0, 0.82], [0.27, 0.16, 0.27], PEACH);
      k.put("ball", [x, 0.1, 0.82], [0.25, 0.22, 0.25], ink);
    }
  },
  gym(k: Kit) {
    k.put("box", [0, 0, -0.05], [1.6, 0.82, 1], LILAC, "walls", { seed: 0.4 });
    k.put("box", [0, 0.82, -0.05], [1.7, 0.08, 1.1], NAVY);
    k.put("drum", [-0.95, 1.38, 0], [0.12, 1.9, 0.12], NAVY, "plain", { roll: -Math.PI / 2 });
    for (const [x, size] of [
      [-0.84, 0.62],
      [-0.64, 0.88],
      [0.5, 0.88],
      [0.7, 0.62],
    ] as const) {
      k.put("drum", [x, 1.38, 0], [size, 0.15, size], ORANGE, "plain", { roll: -Math.PI / 2 });
    }
  },
  pool(k: Kit) {
    k.put("box", [0, 0, 0], [2.2, 0.2, 1.5], PAPER);
    k.put("box", [0, 0.02, 0], [1.95, 0.2, 1.25], TEAL, "water");
    for (const z of [-0.2, 0.2]) k.put("box", [0, 0.21, z], [1.9, 0.03, 0.05], RED, "stripes");
    k.put("box", [-0.98, 0.2, -0.45], [0.12, 0.9, 0.12], NAVY);
    k.put("box", [-0.6, 1.08, -0.45], [0.95, 0.07, 0.34], YELLOW);
    k.put("box", [0.95, 0.2, -0.55], [0.05, 0.85, 0.05], NAVY);
    k.put("cone", [0.95, 0.95, -0.55], [0.95, 0.34, 0.95], PINK, "stripes");
  },
  park(k: Kit) {
    k.put("drum", [0, 0, 0], [2.1, 0.05, 1.5], [0, 0, 0.55, 0.42]);
    tree(k, -0.62, -0.3, 1.5);
    tree(k, 0.55, -0.42, 1.9);
    tree(k, 0.05, 0.2, 1.05);
    k.put("box", [-0.45, 0.05, 0.6], [0.55, 0.16, 0.2], ORANGE);
  },
  party(k: Kit) {
    k.put("drum", [0, 0, -0.05], [1.7, 0.09, 1.5], PAPER);
    k.put("drum", [0, 0.09, -0.05], [1.45, 0.62, 1.25], PINK);
    k.put("drum", [0, 0.66, -0.05], [1.5, 0.14, 1.3], LEMON);
    k.put("drum", [0, 0.8, -0.05], [0.88, 0.55, 0.78], TEAL);
    k.put("drum", [0, 1.31, -0.05], [0.92, 0.12, 0.82], LEMON);
    for (const x of [-0.24, 0, 0.24]) {
      k.put("box", [x, 1.42, -0.05], [0.08, 0.3, 0.08], RED);
      k.put("ball", [x, 1.7, -0.05], [0.15, 0.24, 0.15], YELLOW, "light");
    }
    for (const [x, y, ink] of [
      [-1.05, 1.5, YELLOW],
      [-0.85, 1.95, TEAL],
      [1.02, 1.7, RED],
      [0.86, 2.15, GREEN],
    ] as const) {
      k.put("box", [x, 0, -0.15], [0.02, y, 0.02], NAVY);
      k.put("ball", [x, y, -0.15], [0.42, 0.5, 0.42], ink);
    }
  },
  airport(k: Kit) {
    k.put("drum", [-0.72, 0, -0.35], [0.4, 1.6, 0.4], PAPER);
    k.put("drum", [-0.72, 1.6, -0.35], [0.8, 0.36, 0.8], TEAL, "glass");
    k.put("drum", [-0.72, 1.96, -0.35], [0.9, 0.09, 0.9], RED);
    k.put("drum", [-0.42, 0.42, 0.25], [0.36, 1.55, 0.36], PAPER, "plain", { roll: -Math.PI / 2 });
    k.put("ball", [1.12, 0.25, 0.25], [0.42, 0.35, 0.35], PAPER);
    k.put("box", [0.35, 0.4, 0.25], [0.42, 0.06, 1.7], PINK);
    k.put("box", [-0.32, 0.5, 0.25], [0.3, 0.55, 0.06], PINK);
  },
  station(k: Kit) {
    k.put("box", [0, 0, -0.45], [2.3, 0.16, 0.6], PAPER);
    for (const x of [-0.8, 0, 0.8]) k.put("box", [x, 0.16, -0.5], [0.07, 1.1, 0.07], NAVY);
    k.put("box", [0, 1.26, -0.4], [2.3, 0.09, 0.95], GREEN, "tiles");
    k.put("box", [0, 0.14, 0.25], [2.1, 0.66, 0.56], RED, "walls", { seed: 0.15 });
    k.put("box", [0, 0.8, 0.25], [2, 0.09, 0.48], NAVY);
    k.put("box", [0, 0.02, 0.25], [2.2, 0.1, 0.5], NAVY);
    k.put("box", [1.06, 0.3, 0.25], [0.04, 0.32, 0.4], GLOW, "light");
  },
  online(k: Kit) {
    k.put("box", [0, 0, 0.42], [1.7, 0.1, 0.95], PAPER);
    k.put("box", [0, 0.1, 0.36], [1.4, 0.03, 0.5], LILAC, "stripes");
    k.put("box", [0, 0.08, -0.1], [1.75, 1.3, 0.09], NAVY, "plain", { tilt: -0.16 });
    k.put("box", [0, 0.2, -0.05], [1.55, 1.08, 0.07], TEAL, "light", { tilt: -0.16 });
    k.put("ball", [0, 0.72, 0.02], [0.4, 0.44, 0.1], PAPER, "light");
    k.put("ball", [0, 0.2, 0.05], [0.8, 0.52, 0.1], YELLOW, "light");
  },
  salon(k: Kit) {
    k.put("box", [0, 0, 0], [1.25, 1, 0.95], ROSE, "walls", { seed: 0.35 });
    k.put("box", [0, 1, 0], [1.36, 0.1, 1.05], PINK);
    k.put("drum", [0.92, 0, 0.3], [0.32, 0.14, 0.32], NAVY);
    k.put("drum", [0.92, 0.14, 0.3], [0.26, 1.35, 0.26], RED, "stripes");
    k.put("ball", [0.92, 1.44, 0.3], [0.34, 0.3, 0.34], GLOW, "light");
  },
  garage(k: Kit) {
    k.put("box", [-0.1, 0, -0.35], [1.75, 1.05, 0.9], ORANGE);
    k.put("box", [-0.1, 0, 0.11], [1.2, 0.74, 0.04], NAVY);
    k.put("box", [-0.1, 1.05, -0.35], [1.85, 0.1, 1], NAVY);
    car(k, 0.05, 0.55, TEAL);
    k.put("drum", [0.55, 1.15, -0.35], [0.5, 0.2, 0.5], NAVY);
    k.put("drum", [0.55, 1.35, -0.35], [0.5, 0.2, 0.5], NAVY);
  },
  stage(k: Kit) {
    k.put("box", [0, 0, 0], [2.1, 0.3, 1.3], NAVY);
    k.put("box", [0, 0.3, -0.5], [2, 1.35, 0.1], PINK, "stripes");
    k.put("box", [0, 1.65, -0.35], [2.2, 0.14, 0.45], NAVY);
    for (const x of [-0.65, 0.65]) k.put("cone", [x, 0.3, -0.15], [0.62, 1.35, 0.5], GLOW, "light");
    k.put("box", [0, 0.3, 0.2], [0.04, 0.62, 0.04], PAPER);
    k.put("ball", [0, 0.86, 0.2], [0.17, 0.2, 0.17], YELLOW, "light");
  },
  hotel(k: Kit) {
    k.put("box", [0, 0, 0], [1.25, 1.95, 0.95], PEACH, "walls", { seed: 0.65 });
    k.put("box", [0, 1.95, 0], [1.38, 0.12, 1.08], TEAL);
    k.put("box", [0.74, 0.65, 0.35], [0.2, 1.3, 0.2], PINK, "light");
    k.put("box", [0, 0, 0.6], [0.7, 0.06, 0.45], RED);
    awning(k, 0.7, 0.55, 0.42, YELLOW);
  },
  worship(k: Kit) {
    k.put("box", [0.25, 0, 0], [1.35, 0.85, 0.95], PAPER, "walls", { seed: 0.25 });
    k.put("gable", [0.25, 0.85, 0], [1.5, 0.6, 1.1], LILAC, "tiles");
    k.put("box", [-0.65, 0, 0], [0.55, 1.5, 0.55], PAPER, "walls", { seed: 0.95 });
    k.put("ball", [-0.65, 1.32, 0], [0.7, 0.75, 0.7], YELLOW);
    k.put("cone", [-0.65, 1.98, 0], [0.14, 0.42, 0.14], YELLOW);
  },
  other(k: Kit) {
    k.put("drum", [0, 0, 0], [1.6, 0.55, 1.3], PAPER, "stripes");
    k.put("cone", [0, 0.55, 0], [1.85, 0.95, 1.55], YELLOW, "stripes");
    k.put("box", [0, 0, 0.62], [0.36, 0.45, 0.08], NAVY);
    flag(k, 0, 1.9, 0, PINK);
  },
};

export const buildPlace = (k: Kit, kind: PlaceKind) => PLACES[kind](k);

/** The colour of the pavement in front, so a stretch of road tells you what it is for. */
export const PAVEMENT: Record<PlaceKind, Ink> = {
  home: PEACH,
  work: TEAL,
  school: YELLOW,
  clinic: PINK,
  food: RED,
  cafe: ORANGE,
  shop: GREEN,
  gym: LILAC,
  pool: TEAL,
  park: GREEN,
  party: PINK,
  airport: LILAC,
  station: RED,
  online: MINT,
  salon: ROSE,
  garage: ORANGE,
  stage: PINK,
  hotel: PEACH,
  worship: LILAC,
  other: LEMON,
};

/** A person made of a coat and a head. Children are smaller. */
export const buildPerson = (k: Kit, coat: Ink, child: boolean) => {
  const s = child ? 0.68 : 1;
  k.put("coat", [0, 0, 0], [0.4 * s, 0.6 * s, 0.4 * s], coat, "light");
  k.put("ball", [0, 0.56 * s, 0], [0.3 * s, 0.3 * s, 0.3 * s], [0, 0.22, 0.3, 0], "light");
};

/** The ordinary town around your day. It stays pale, so it never competes. */
export const buildNeighbour = (k: Kit, seed: number) => {
  if (seed < 0.62) return tree(k, 0, 0, 0.7 + seed);
  const tall = 0.45 + (seed * 7 - Math.floor(seed * 7)) * 0.5;
  k.put("box", [0, 0, 0], [0.8, tall, 0.7], PAPER, "walls", { seed });
  k.put("gable", [0, tall, 0], [0.92, 0.36, 0.84], seed > 0.8 ? PEACH : MINT, "tiles");
};

/** How tall each one is, so its name can hang above it. */
export const HEIGHT: Record<PlaceKind, number> = {
  home: 1.75,
  work: 2.5,
  school: 1.95,
  clinic: 2.1,
  food: 2,
  cafe: 1.75,
  shop: 1.85,
  gym: 1.8,
  pool: 1.2,
  park: 1.9,
  party: 1.95,
  airport: 2,
  station: 1.35,
  online: 1.4,
  salon: 1.7,
  garage: 1.5,
  stage: 1.8,
  hotel: 2.1,
  worship: 2.2,
  other: 1.9,
};
