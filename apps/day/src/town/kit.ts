import * as THREE from "three";
import type { Ink } from "./inks";
import { SHAPES, type Shape } from "./shapes";

/** How a surface is printed. The numbers are read by the shader. */
export const SURFACE = {
  plain: 0,
  walls: 1,
  glass: 2,
  tiles: 3,
  stripes: 4,
  light: 5,
  leaves: 6,
  water: 7,
  ground: 8,
  shadow: 9,
  pool: 10,
  road: 11,
} as const;
export type Surface = keyof typeof SURFACE;

type Vec = [number, number, number];
export type Extra = { turn?: number; tilt?: number; roll?: number; seed?: number };

/** All pieces of one shape, drawn in one go. */
class Pile {
  readonly mesh: THREE.InstancedMesh;
  private ink: THREE.InstancedBufferAttribute;
  private meta: THREE.InstancedBufferAttribute;
  count = 0;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    private room: number,
  ) {
    this.ink = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
    this.meta = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
    geometry.setAttribute("aInk", this.ink);
    geometry.setAttribute("aMeta", this.meta);
    this.mesh = new THREE.InstancedMesh(geometry, material, room);
    this.mesh.frustumCulled = false;
  }

  add(matrix: THREE.Matrix4, ink: Ink, surface: number, seed: number, own: number) {
    if (this.count === this.room) return;
    this.mesh.setMatrixAt(this.count, matrix);
    this.ink.setXYZW(this.count, ...ink);
    this.meta.setXYZW(this.count, surface, seed, 0, own);
    this.count++;
  }

  done() {
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = this.ink.needsUpdate = this.meta.needsUpdate = true;
  }
}

/** Puts paper shapes down. Move to a place with `at`, then build there in local units with the front towards +z. */
export class Kit {
  readonly scene = new THREE.Scene();
  /** 1 while building something this copy changed: it prints in full colour */
  own = 0;
  private piles: Record<Shape, Pile>;
  private base = new THREE.Matrix4();
  private piece = new THREE.Matrix4();
  private spin = new THREE.Quaternion();
  private angles = new THREE.Euler();
  private spot = new THREE.Vector3();
  private size = new THREE.Vector3();

  constructor(material: THREE.Material) {
    const room: Record<Shape, number> = {
      box: 1600,
      gable: 160,
      ball: 520,
      drum: 260,
      cone: 60,
      hip: 60,
      coat: 60,
    };
    this.piles = Object.fromEntries(
      (Object.keys(SHAPES) as Shape[]).map((shape) => {
        const pile = new Pile(SHAPES[shape](), material, room[shape]);
        this.scene.add(pile.mesh);
        return [shape, pile];
      }),
    ) as Record<Shape, Pile>;
  }

  begin() {
    for (const pile of Object.values(this.piles)) pile.count = 0;
    this.own = 0;
    this.at(0, 0, 0);
  }
  end() {
    for (const pile of Object.values(this.piles)) pile.done();
  }

  at(
    x: number,
    y: number,
    z: number,
    o: { turn?: number; lean?: number; size?: number; stretch?: number } = {},
  ) {
    const size = o.size ?? 1;
    this.angles.set(0, o.turn ?? 0, o.lean ?? 0, "YXZ");
    this.size.set(size, size * (o.stretch ?? 1), size);
    this.base.compose(this.spot.set(x, y, z), this.spin.setFromEuler(this.angles), this.size);
  }

  put(shape: Shape, where: Vec, size: Vec, ink: Ink, surface: Surface = "plain", o: Extra = {}) {
    this.angles.set(o.tilt ?? 0, o.turn ?? 0, o.roll ?? 0, "YXZ");
    this.piece.compose(this.spot.set(...where), this.spin.setFromEuler(this.angles), this.size.set(...size));
    this.piles[shape].add(this.piece.premultiply(this.base), ink, SURFACE[surface], o.seed ?? 0, this.own);
  }
}
