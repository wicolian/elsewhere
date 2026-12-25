/**
 * The day is a road. Time runs along it at one speed, so a thing that takes long is long on the road.
 * The road winds through the picture in rows, morning at the top and night at the bottom.
 */
export type Spot = {
  x: number;
  z: number;
  /** which way the road runs here, as an angle around the up axis */
  turn: number;
  /** from the road towards the side where your own things stand */
  back: [x: number, z: number];
};

export type Road = {
  start: number;
  end: number;
  rows: number;
  /** length of the straight part of a row */
  straight: number;
  /** length of one hour */
  hour: number;
  at(minute: number): Spot;
};

/** Distance between two rows. */
export const GAP = 6.5;
/** How steeply the camera looks down. */
export const PITCH = 0.86;
const BEND = GAP / 2;
const HALF_TURN = Math.PI * BEND;

/** Room around the road, in screen units: buildings and their names above, people below, bends at the sides. */
const ABOVE = 4.9;
const BELOW = 2.7;
export const BESIDE = 3.1;
/** An hour shorter than this and neighbours no longer fit side by side. */
const SHORTEST_HOUR = 3.3;

/** The height of the picture that a road with this many rows needs. */
export const tallOf = (rows: number) => (rows - 1) * GAP * Math.sin(PITCH) + ABOVE + BELOW;
/** How far the middle of the picture lies below the middle of the road. */
export const SINK = (BELOW - ABOVE) / 2;

/** The road that shows this day largest in a picture of this shape (width divided by height). */
export function layRoad(start: number, end: number, aspect: number): Road {
  const hours = (end - start) / 60;
  for (let rows = 1; ; rows++) {
    const straight = Math.max(1.5, tallOf(rows) * aspect - GAP - 2 * BESIDE);
    const hour = (rows * straight + (rows - 1) * HALF_TURN) / hours;
    if (hour >= SHORTEST_HOUR || rows === 9)
      return { start, end, rows, straight, hour, at: walk(start, rows, straight, hour) };
  }
}

function walk(start: number, rows: number, straight: number, hour: number) {
  const lap = straight + HALF_TURN;
  return (minute: number): Spot => {
    const gone = ((minute - start) / 60) * hour;
    const row = Math.min(rows - 1, Math.max(0, Math.floor(gone / lap)));
    const along = gone - row * lap;
    const way = row % 2 ? -1 : 1;
    const z = (row - (rows - 1) / 2) * GAP;
    if (along <= straight || row === rows - 1) {
      return { x: way * (along - straight / 2), z, turn: way > 0 ? 0 : Math.PI, back: [0, -1] };
    }
    const angle = (along - straight) / BEND;
    const outward: [number, number] = [way * Math.sin(angle), -Math.cos(angle)];
    // Past the middle of a bend, outward points at the row below. The inside of the bend has room.
    const side = angle < 1.8 ? 1 : -1;
    return {
      x: way * (straight / 2) + outward[0] * BEND,
      z: z + BEND + outward[1] * BEND,
      turn: Math.atan2(-Math.sin(angle), way * Math.cos(angle)),
      back: [outward[0] * side, outward[1] * side],
    };
  };
}

/** Halfway between two roads, for the moment the picture changes shape. */
export function between(a: Road, b: Road, k: number): Road {
  const at = (minute: number): Spot => {
    const p = a.at(minute);
    const q = b.at(minute);
    const mix = (from: number, to: number) => from + (to - from) * k;
    const swing = Math.atan2(Math.sin(q.turn - p.turn), Math.cos(q.turn - p.turn));
    return {
      x: mix(p.x, q.x),
      z: mix(p.z, q.z),
      turn: p.turn + swing * k,
      back: [mix(p.back[0], q.back[0]), mix(p.back[1], q.back[1])],
    };
  };
  return { ...b, hour: a.hour + (b.hour - a.hour) * k, at };
}
