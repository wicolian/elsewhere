import * as THREE from "three";
import { COATS, type Ink } from "./inks";
import { Kit } from "./kit";
import { PAVEMENT, buildNeighbour, buildPerson, buildPlace } from "./places";
import { GAP, type Road } from "./road";
import { TILE, type Actor, type Stage } from "./stage";

const random = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const STONE: Ink = [0, 0.04, 0.1, 0];
const KERB: Ink = [0.3, 0.1, 0, 0];
const HOLE: Ink = [0.95, 0.25, 0, 0.1];
const NAVY: Ink = [0.88, 0.2, 0, 0.2];
const LAMP: Ink = [0, 0.14, 0.95, 0];

/** Your things stand this far behind the road. What others do stands a bit further, in front, so it hides nothing. */
const BEHIND = 1.75;
const BEFORE = 2.05;
const ROAD = 1.2;

/** Builds the whole town for one moment of one day. */
export class Town {
  private kit: Kit;
  constructor(material: THREE.Material) {
    this.kit = new Kit(material);
  }
  get scene() {
    return this.kit.scene;
  }

  /** `big` makes people and buildings larger in a small picture, so they can still be told apart. */
  build(stage: Stage, time: number, big: number) {
    const { kit } = this;
    const { road } = stage;
    kit.begin();
    kit.put("box", [0, -0.1, 0], [400, 0.1, 400], [0, 0, 0, 0], "ground");
    const actors = [...stage.actors.values()];
    const spots = actors.map((actor) => ({ actor, ...placeOf(road, actor) }));
    this.neighbours(road, spots);
    this.road(stage, actors);
    this.lamps(road);
    if (actors.some((actor) => actor.state === "later")) this.gate(road);
    for (const spot of spots) this.building(spot.actor, spot, time, big);
    this.you(stage, time, big);
    kit.end();
  }

  private road(stage: Stage, actors: Actor[]) {
    const { kit } = this;
    const { road, tiles } = stage;
    const long = (TILE / 60) * road.hour;
    tiles.forEach((broken, i) => {
      const minute = road.start + (i + 0.5) * TILE;
      const { x, z, turn } = road.at(minute);
      const here = actors.filter((a) => a.onRoad > 0.5 && a.mine && minute > a.from && minute < a.until);
      const on = here.find((a) => !a.light);
      const near = here.find((a) => a.light);
      const past = minute < stage.you - TILE;
      kit.at(x, 0, z, { turn });
      kit.put(
        "box",
        [0, 0, 0],
        [long * 1.02, 0.03 + broken * 0.005, ROAD + 0.22],
        broken > 0.25 ? HOLE : KERB,
        "road",
      );
      kit.own = on?.changed ? 1 : 0;
      const [r1, r2, r3] = [random(i), random(i + 40), random(i + 80)];
      const ink = on && !past ? PAVEMENT[on.kind] : STONE;
      kit.put(
        "box",
        [(r1 - 0.5) * broken * 0.5, 0.03 - broken * 0.05, (r2 - 0.5) * broken * 1.3],
        [long * (0.93 - broken * 0.25), 0.07, ROAD * (1 - broken * 0.42)],
        ink,
        "road",
        { turn: (r3 - 0.5) * broken * 1.5, tilt: (r1 - 0.5) * broken * 0.9, roll: (r2 - 0.5) * broken * 0.9 },
      );
      if (near && !past && broken < 0.25) {
        kit.own = near.changed ? 1 : 0;
        kit.put("box", [0, 0.03, ROAD * 0.36], [long * 0.93, 0.09, ROAD * 0.28], PAVEMENT[near.kind], "road");
      }
      kit.own = 0;
    });
  }

  private lamps(road: Road) {
    const { kit } = this;
    for (let minute = Math.ceil(road.start / 60) * 60; minute <= road.end; minute += 60) {
      const { x, z, back } = road.at(minute);
      const [px, pz] = [x - back[0] * 0.86, z - back[1] * 0.86];
      kit.at(px, 0, pz);
      kit.put("drum", [0, 0.012, 0], [4.4, 0.01, 4.4], LAMP, "pool");
      kit.put("box", [0, 0, 0], [0.07, 0.78, 0.07], NAVY);
      kit.put("ball", [0, 0.74, 0], [0.24, 0.28, 0.24], LAMP, "light");
    }
  }

  /** The end of the day. Behind it wait the things you moved to another one. */
  private gate(road: Road) {
    const { x, z, turn } = road.at(road.end);
    this.kit.at(x, 0, z, { turn });
    for (const side of [-0.85, 0.85]) this.kit.put("box", [0.1, 0, side], [0.16, 1.25, 0.16], NAVY);
    this.kit.put("box", [0.1, 1.2, 0], [0.18, 0.26, 2], [0, 0.95, 0.12, 0], "stripes");
  }

  private building(actor: Actor, at: ReturnType<typeof placeOf>, time: number, big: number) {
    const { kit } = this;
    const { x, z, turn } = at;
    const grown = actor.age < 1 ? 1 - Math.pow(1 - actor.age, 3) * Math.cos(actor.age * 9) : 1;
    const size = big * grown * (1 - actor.later * 0.3) * (actor.mine ? 1 : 0.9);
    const up = Math.sin(actor.hop * Math.PI) * 1.5;
    const off = actor.state === "off";
    kit.own = 0;
    kit.at(x, 0, z, { turn, size });
    kit.put("box", [0.34, 0.006, -0.12], [2.15, 0.012, 1.35], NAVY, "shadow", { turn: 0.2 });
    kit.own = actor.changed ? 1 : 0;
    if (off) {
      // what is left of a thing you dropped: its outline on the grass
      for (const side of [-1, 1]) {
        kit.put("box", [side * 0.95, 0, 0], [0.07, 0.05, 1.3], [0, 0.9, 0.1, 0], "light");
        kit.put("box", [0, 0, side * 0.62], [1.96, 0.05, 0.07], [0, 0.9, 0.1, 0], "light");
      }
      kit.put("box", [0, 0, 0], [2.1, 0.05, 0.07], [0, 0.9, 0.1, 0], "light", { turn: 0.58 });
      kit.own = 0;
      return;
    }
    const sway =
      actor.lean * (0.2 + Math.sin(time * 2.2 + actor.from) * 0.025) * (random(actor.from) > 0.5 ? 1 : -1);
    kit.at(x, up * big, z, { turn, size, lean: sway, stretch: 1 + Math.sin(actor.hop * Math.PI * 2) * 0.12 });
    buildPlace(kit, actor.kind);
    actor.people.forEach((person, i) => {
      if (actor.later > 0.5) return;
      const along = (i - (actor.people.length - 1) / 2) * 0.46 * big;
      const step = Math.abs(Math.sin(time * 2.4 + i * 1.7 + actor.from)) * 0.05;
      kit.at(x + along - 0.1, up * big + step, z + (actor.mine ? 0.98 : 1.0) * big, { size: big * 1.08 });
      buildPerson(kit, COATS[person.coat % COATS.length]!, person.child);
    });
    kit.own = 0;
  }

  private you(stage: Stage, time: number, big: number) {
    const { x, z } = stage.road.at(stage.you);
    const step = Math.abs(Math.sin(time * 5)) * 0.08;
    this.kit.at(x, 0.1 + step, z, { size: big * 1.55 });
    this.kit.own = 1;
    buildPerson(this.kit, COATS[0]!, false);
    this.kit.own = 0;
  }

  private neighbours(road: Road, spots: { x: number; z: number }[]) {
    const wide = road.straight / 2 + GAP;
    const deep = ((road.rows - 1) / 2) * GAP + GAP;
    for (let i = 0; i < 230; i++) {
      const x = (random(i * 3.1) * 2 - 1) * (wide + 6);
      const z = (random(i * 5.7 + 9) * 2 - 1) * (deep + 2);
      if (spots.some((spot) => Math.abs(spot.x - x) < 1.9 && Math.abs(spot.z - z) < 1.6)) continue;
      if (nearRoad(road, x, z)) continue;
      this.kit.at(x, 0, z, { turn: (random(i + 5) - 0.5) * 0.7, size: 0.72 });
      this.kit.put("box", [0.2, 0.004, -0.08], [0.95, 0.008, 0.7], NAVY, "shadow", { turn: 0.2 });
      buildNeighbour(this.kit, random(i + 71));
    }
  }
}

/** Where a building stands, and how far it is turned so you see two of its sides. */
export function placeOf(road: Road, actor: Actor) {
  const spot = road.at(actor.seat);
  const away = actor.side > 0 ? BEHIND * actor.side : BEFORE * actor.side;
  const end = road.at(road.end);
  const way = Math.cos(end.turn) > 0 ? 1 : -1;
  const late = {
    x: end.x + way * (1.7 + (actor.slot % 2) * 2),
    z: end.z - 0.7 + Math.floor(actor.slot / 2) * 2,
  };
  const mix = (a: number, b: number) => a + (b - a) * actor.later;
  return {
    x: mix(spot.x + spot.back[0] * away, late.x),
    z: mix(spot.z + spot.back[1] * away, late.z),
    turn: (random(actor.from * 1.3 + actor.kind.length) - 0.5) * 0.36 - 0.14,
  };
}

function nearRoad(road: Road, x: number, z: number) {
  const half = road.straight / 2;
  for (let row = 0; row < road.rows; row++) {
    const rz = (row - (road.rows - 1) / 2) * GAP;
    if (Math.abs(x) < half + 0.4 && Math.abs(z - rz) < 1.15) return true;
    if (row === road.rows - 1) break;
    const side = row % 2 ? -1 : 1;
    const ring = Math.hypot(x - side * half, z - rz - GAP / 2);
    if (x * side > half - 0.5 && Math.abs(ring - GAP / 2) < 1.15) return true;
  }
  return false;
}
