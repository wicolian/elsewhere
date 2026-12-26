import type { Day, Thing } from "day-rules";
import { whereabouts, type Whereabouts } from "day-rules";

/** Where a toy stands, in hundredths of the town. */
export type Spot = { key: string; name: string; toy: string; x: number; y: number };

/** Behind to front, so that whoever stands lower stands in front. */
export const SHOP_TOWN: readonly Spot[] = [
  { key: "School", name: "School", toy: "school", x: 13, y: 27 },
  { key: "Office", name: "Office", toy: "office", x: 38, y: 24 },
  { key: "Station", name: "Station", toy: "station", x: 63, y: 26 },
  { key: "Clinic", name: "Clinic", toy: "clinic", x: 87, y: 28 },
  { key: "Cafe", name: "Cafe", toy: "cafe", x: 12, y: 58 },
  { key: "Online", name: "Online", toy: "online", x: 88, y: 58 },
  { key: "Home", name: "Home", toy: "home", x: 12, y: 88 },
  { key: "Shop", name: "Shop", toy: "shop", x: 37, y: 89 },
  { key: "Workshop", name: "Workshop", toy: "garage", x: 63, y: 89 },
  { key: "Park", name: "Park", toy: "park", x: 88, y: 88 },
];
/** Whoever has nothing to do is on the green in the middle. */
export const GREEN: Spot = { key: "free", name: "Free", toy: "bench", x: 50, y: 51 };

export type Mate = {
  key: string;
  name: string;
  ink: number;
  /** The key of a spot. */
  spot: string;
  is: Whereabouts["is"];
  says: string;
  /** Something of theirs does not work. */
  bad: boolean;
};

/** Somebody on their way stands at the side of the place they go to, and whoever is ill is at home. */
export function whereIn(
  day: Day,
  who: string,
  minute: number,
): { spot: string; is: Whereabouts["is"]; thing: Thing | null } {
  const { is, thing } = whereabouts(day, who, minute);
  const spot =
    is === "out" ? "Home" : is === "late" ? "Home" : is === "free" || !thing ? GREEN.key : thing.where;
  return { spot, is, thing };
}
