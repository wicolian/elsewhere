import type { LinkId } from "market-sim";

export type Spot = { x: number; y: number };
/** Everything one print needs at one instant. The press knows nothing about Convex or agents. */
export type Scene = {
  riders: { x: number; y: number; face: number; load: number; hired: boolean }[];
  /** what each rider still has to ride, as corner points */
  trails: { points: Spot[]; load: number }[];
  /** homes that are waiting, 0 calm to 1 furious */
  waiting: { x: number; y: number; heat: number }[];
  closed: Partial<Record<LinkId, number>>; // 0 open, 1 fully gone
  ferries: Partial<Record<"north" | "south", number>>; // 0 not hired, 1 running
  storm: number;
  /** true once a copy has started writing its own riders and orders */ own?: boolean;
};
export const emptyScene = (): Scene => ({ riders: [], trails: [], waiting: [], closed: {}, ferries: {}, storm: 0 });
