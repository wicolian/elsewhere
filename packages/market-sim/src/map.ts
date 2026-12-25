// The floating market, drawn by hand. One character is one pontoon tile.
//   space water   . lane   * rider depot (walkable)   s stall   h home   H tall home
//   o tree        l lantern post                      Y the big lantern tree
//   a b c d e f g   bridge tiles (walkable while that bridge is open)
const A = ["ohHhh.hhHo ", "...........", "hHhsh.shhHh", "hhohh.hHhoh", "...........", "HhhHh.hhshh", "hohhs.Hhhoh", "...........", " hhHh.ohHh "];
const D = [" ohhh.hhHo ", "...........", "hhHhs.hohhh", "hohhh.hhhHh", "...........", "shhHh.shhho", "hhhoh.Hhhhh", "...........", " hoHh.hhho "];
const C = [" ss.ss.sls.ss ", "..............", "sHs.ls.sHl.shs", "hsl.ss.lss.lsh", "..............", "ssl........lss", "shs..l..l..shs", "......Y.......", "shs..l..l..shs", "ssl........lss", "..............", "hss.sl.ssl.ssh", "shs.ss.lHs.shs", "..............", " ls.sh.hsl.ss "];
const B = ["  oHhH.hhHo  ", " ........... ", " hHhhs.hHhho ", "ohhHhh.sHhhHh", ".............", "hHhohh.HhhHhh", "hhsHhh.hhohHh", ".............", "hhHhho.hHhshh", "Hhhshh.hhHhho", ".............", " ohHhh.hhHho "];
const E = [" hhoHh.shhHo ", ".............", "shHhhh.hhohhs", "hhhohH.HhhHhh", ".............", "hohhsh.hhHhoh", "hhHhhh.shhhHh", ".............", "ohhHhs.hhohHh", " hhohh.Hhhho ", " ........... ", "  hHoh.hHh   "];
const F = [" oh.ho  ", "**......", "hs*.*sho", "oh*.*hho", "........"];

export const WIDTH = 51;
export const HEIGHT = 33;

export type IsleId = "saltgate" | "kilnhill" | "lantern" | "reedside" | "moonpier" | "slipway";
export type BridgeId = "a" | "b" | "c" | "d" | "e" | "f" | "g";
export type FerryId = "north" | "south";
export type LinkId = BridgeId | FerryId;

export const ISLES: Record<IsleId, { name: string; x: number; y: number; rows: string[] }> = {
  saltgate: { name: "Saltgate", x: 1, y: 3, rows: A },
  kilnhill: { name: "Kilnhill", x: 38, y: 0, rows: B },
  lantern: { name: "Lantern Row", x: 18, y: 9, rows: C },
  reedside: { name: "Reedside", x: 1, y: 21, rows: D },
  moonpier: { name: "Moonpier", x: 38, y: 21, rows: E },
  slipway: { name: "Slipway", x: 21, y: 27, rows: F },
};

export const BRIDGES: Record<BridgeId, { name: string; from: [number, number]; to: [number, number] }> = {
  a: { name: "Salt Bridge", from: [12, 10], to: [17, 10] },
  b: { name: "Long Bridge", from: [32, 10], to: [37, 10] },
  c: { name: "Reed Bridge", from: [12, 22], to: [17, 22] },
  d: { name: "West Walk", from: [6, 12], to: [6, 20] },
  e: { name: "Pier Bridge", from: [32, 22], to: [37, 22] },
  f: { name: "Slip Bridge", from: [24, 24], to: [24, 26] },
  g: { name: "East Walk", from: [44, 12], to: [44, 20] },
};

// Ferries cross open water between two lane tiles. Closed until somebody hires them.
export const FERRIES: Record<FerryId, { name: string; from: [number, number]; to: [number, number] }> = {
  north: { name: "Kiln Ferry", from: [31, 16], to: [38, 7] },
  south: { name: "Pier Ferry", from: [28, 28], to: [38, 28] },
};

export type Tile = { x: number; y: number; ch: string; isle?: IsleId; bridge?: BridgeId };

const grid: (Tile | undefined)[] = new Array(WIDTH * HEIGHT);
export const cell = (x: number, y: number) => y * WIDTH + x;
export const xy = (c: number): [number, number] => [c % WIDTH, Math.floor(c / WIDTH)];

for (const [id, isle] of Object.entries(ISLES) as [IsleId, (typeof ISLES)[IsleId]][])
  isle.rows.forEach((row, dy) => [...row].forEach((ch, dx) => {
    if (ch !== " ") grid[cell(isle.x + dx, isle.y + dy)] = { x: isle.x + dx, y: isle.y + dy, ch, isle: id };
  }));
for (const [id, b] of Object.entries(BRIDGES) as [BridgeId, (typeof BRIDGES)[BridgeId]][])
  for (let x = b.from[0]; x <= b.to[0]; x++) for (let y = b.from[1]; y <= b.to[1]; y++)
    grid[cell(x, y)] = { x, y, ch: id, bridge: id };

export const TILES: Tile[] = grid.filter((t): t is Tile => !!t);
export const tileAt = (x: number, y: number): Tile | undefined =>
  x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT ? undefined : grid[cell(x, y)];
export const isWalkable = (t: Tile | undefined): boolean => !!t && (t.ch === "." || t.ch === "*" || !!t.bridge);

const SIDES = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;
/** The lane tile a building opens on to. */
export const doorOf = (t: Tile): number => {
  for (const [dx, dy] of SIDES) if (isWalkable(tileAt(t.x + dx, t.y + dy))) return cell(t.x + dx, t.y + dy);
  throw new Error(`No door for ${t.ch} at ${t.x},${t.y}`);
};

export type Plot = { id: string; x: number; y: number; isle: IsleId; door: number; tall: boolean };
const plots = (chars: string, prefix: string): Plot[] =>
  TILES.filter((t) => chars.includes(t.ch) && t.isle).map((t, i) => ({ id: `${prefix}${i}`, x: t.x, y: t.y, isle: t.isle!, door: doorOf(t), tall: t.ch === "H" }));
export const HOMES: Plot[] = plots("hH", "h");
export const STALL_PLOTS: Plot[] = plots("s", "s");
export const DEPOT_CELLS: number[] = TILES.filter((t) => t.ch === "*").map((t) => cell(t.x, t.y));
