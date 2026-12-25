import * as THREE from "three";
import { BRIDGES, FERRIES, HEIGHT, TILES, WIDTH, doorOf, isWalkable, tileAt, xy, type FerryId } from "market-sim";
import * as shapes from "./shapes";
import type { Scene } from "./model";

type Ink = [blue: number, pink: number, yellow: number, teal: number];
const KIND = { plain: 0, planks: 1, walls: 2, roof: 3, awning: 4, light: 5, leaves: 6, water: 9 } as const;

const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const pick = <T,>(list: readonly T[], n: number): T => list[Math.floor(rnd(n) * list.length) % list.length]!;

const ROOFS: Ink[] = [[0, 0.95, 0.35, 0], [0, 0.55, 0.95, 0], [0, 0.1, 0.1, 0.95], [0, 0.85, 0, 0.1], [0, 0.05, 0.85, 0.75], [0, 0.3, 0.05, 0.5], [0.45, 0.5, 0, 0.2]];
const WALLS: Ink[] = [[0, 0.06, 0.12, 0], [0, 0.22, 0.12, 0], [0, 0.04, 0.05, 0.2], [0, 0.12, 0.3, 0]];
const CLOTH: Ink[] = [[0, 1, 0.5, 0], [0, 0.9, 0, 0], [0, 0, 0.1, 1], [0, 0.45, 1, 0], [0.5, 0.6, 0, 0]];

/** One instanced shape. Static ones are filled once, moving ones are refilled for every print. */
class Batch {
  readonly mesh: THREE.InstancedMesh;
  private ink: THREE.InstancedBufferAttribute; private meta: THREE.InstancedBufferAttribute; private n = 0;
  private static m = new THREE.Matrix4(); private static q = new THREE.Quaternion(); private static e = new THREE.Euler();
  private static p = new THREE.Vector3(); private static s = new THREE.Vector3();
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private max: number) {
    this.ink = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.meta = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    geometry.setAttribute("aInk", this.ink); geometry.setAttribute("aMeta", this.meta);
    this.mesh = new THREE.InstancedMesh(geometry, material, max); this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  clear() { this.n = 0; }
  add(at: [number, number, number], size: [number, number, number], ink: Ink, kind: number, o: { turn?: number; tilt?: number; roll?: number; seed?: number; glow?: number; own?: number } = {}) {
    if (this.n >= this.max) return;
    const { m, q, e, p, s } = Batch;
    m.compose(p.set(...at), q.setFromEuler(e.set(o.tilt ?? 0, o.turn ?? 0, o.roll ?? 0, "YXZ")), s.set(...size));
    this.mesh.setMatrixAt(this.n, m); this.ink.setXYZW(this.n, ...ink); this.meta.setXYZW(this.n, kind, o.seed ?? 0, o.glow ?? 0, o.own ?? 0); this.n++;
  }
  done() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.ink.needsUpdate = true; this.meta.needsUpdate = true; }
}

const DECK = 0.34;

/** Where light falls, painted once: lanterns, stalls and a little from every home. */
function lampMap(): THREE.DataTexture {
  const k = 6, w = WIDTH * k, h = HEIGHT * k, f = new Float32Array(w * h);
  const shine = (x: number, y: number, r: number, a: number) => {
    const cx = (x + 0.5) * k, cy = (y + 0.5) * k, R = r * k;
    for (let j = Math.max(0, Math.floor(cy - R)); j < Math.min(h, cy + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i < Math.min(w, cx + R); i++) {
      const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy) / R; if (d < 1) f[j * w + i]! += a * (1 - d) ** 2 * (1 + d);
    }
  };
  for (const t of TILES) {
    if (t.ch === "l") shine(t.x, t.y, 2.9, 0.8); else if (t.ch === "Y") shine(t.x, t.y, 5.5, 0.95);
    else if (t.ch === "s") { const [x, y] = xy(doorOf(t)); shine((t.x + x * 3) / 4, (t.y + y * 3) / 4, 1.5, 0.52); }
    else if (t.ch === "*") shine(t.x, t.y, 2.2, 0.4);
    else if ((t.ch === "h" || t.ch === "H") && rnd(t.x * 7 + t.y * 13) > 0.62) { const [x, y] = xy(doorOf(t)); shine(x, y, 1.9, 0.62); }
    else if (t.bridge && (t.x + t.y) % 3 === 0) shine(t.x, t.y, 1.7, 0.4);
  }
  const px = new Uint8Array(w * h * 4); f.forEach((v, i) => px.fill(Math.min(255, v * 255), i * 4, i * 4 + 4));
  const tex = new THREE.DataTexture(px, w, h); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; return tex;
}

export class City {
  readonly scene = new THREE.Scene();
  readonly lamps = lampMap();
  private boxes: Batch; private roofs: Batch; private cloths: Batch; private balls: Batch; private lampsB: Batch;
  private mBox: Batch; private mBoat: Batch; private mPin: Batch; private mBall: Batch;

  constructor(material: THREE.ShaderMaterial) {
    const add = (g: THREE.BufferGeometry, n: number) => { const b = new Batch(g, material, n); this.scene.add(b.mesh); return b; };
    this.boxes = add(shapes.box(), 2600); this.roofs = add(shapes.roof(), 420); this.cloths = add(shapes.awning(), 120);
    this.balls = add(shapes.ball(), 260); this.lampsB = add(shapes.lamp(), 700);
    this.mBox = add(shapes.box(), 1400); this.mBoat = add(shapes.boat(), 40); this.mPin = add(shapes.pin(), 200); this.mBall = add(shapes.lamp(), 120);
    this.build();
    for (const b of [this.boxes, this.roofs, this.cloths, this.balls, this.lampsB]) b.done();
  }

  private build() {
    const { boxes, roofs, cloths, balls, lampsB } = this;
    boxes.add([(WIDTH - 1) / 2, -0.12, (HEIGHT - 1) / 2], [420, 0.02, 420], [0.93, 0.1, 0, 0.4], KIND.water);
    for (const t of TILES) {
      if (t.bridge) continue;
      const s = t.x * 53 + t.y * 97, at = (y: number): [number, number, number] => [t.x, y, t.y];
      const lane = isWalkable(t);
      boxes.add(at(0), [1, DECK, 1], lane ? [0, 0.16, 0.22, 0] : [0.05, 0.12, 0.1, 0.12], KIND.planks);
      const [dx, dy] = lane || t.ch === "o" || t.ch === "l" || t.ch === "Y" ? [0, 1] : ((d) => [d[0] - t.x, d[1] - t.y])(xy(doorOf(t)));
      const turn = Math.atan2(dx!, dy!);
      if (t.ch === "h" || t.ch === "H") {
        const h = (t.ch === "H" ? 1.62 : 0.66) + rnd(s) * 0.5, w = 0.8 + rnd(s + 1) * 0.1;
        boxes.add(at(DECK), [w, h, w], pick(WALLS, s + 2), KIND.walls, { seed: rnd(s + 3) });
        roofs.add(at(DECK + h), [w + 0.14, 0.42 + rnd(s + 4) * 0.34, w + 0.14], pick(ROOFS, s + 5), KIND.roof, { turn: rnd(s + 6) > 0.5 ? 0 : Math.PI / 2 });
        if (rnd(s + 7) > 0.6) boxes.add([t.x + 0.22, DECK + h + 0.12, t.y - 0.18], [0.12, 0.42, 0.12], [0.1, 0.5, 0.4, 0], KIND.plain);
      } else if (t.ch === "s") {
        boxes.add(at(DECK), [0.84, 0.36, 0.62], pick(WALLS, s + 2), KIND.plain, { turn });
        boxes.add([t.x + dx! * 0.05, DECK + 0.36, t.y + dy! * 0.05], [0.78, 0.13, 0.4], [0, 0.25, 0.95, 0], KIND.light, { turn, glow: 1 });
        cloths.add([t.x + dx! * 0.12, DECK + 0.42, t.y + dy! * 0.12], [0.98, 0.52, 0.96], pick(CLOTH, s + 8), KIND.awning, { turn });
        for (const k of [-0.34, 0, 0.34]) lampsB.add([t.x + dx! * 0.62 + dy! * k, DECK + 0.58, t.y + dy! * 0.62 + dx! * k], [0.13, 0.15, 0.13], [0, 0.35, 1, 0], KIND.light, { glow: 1 });
      } else if (t.ch === "o") {
        boxes.add(at(DECK), [0.12, 0.4, 0.12], [0.3, 0.4, 0.5, 0], KIND.plain);
        balls.add(at(DECK + 0.26), [0.82, 0.86 + rnd(s) * 0.3, 0.82], [0, 0, 0.75, 0.85], KIND.leaves, { seed: rnd(s) });
      } else if (t.ch === "l") {
        boxes.add(at(DECK), [0.07, 1.35, 0.07], [0.6, 0.2, 0, 0], KIND.plain);
        lampsB.add(at(DECK + 1.42), [0.4, 0.46, 0.4], [0, 0.42, 1, 0], KIND.light, { glow: 1 });
      } else if (t.ch === "Y") {
        boxes.add(at(DECK), [0.34, 1.7, 0.34], [0.2, 0.5, 0.5, 0], KIND.plain);
        for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i === 0 ? 0 : 0.95; balls.add([t.x + Math.cos(a) * r, 1.45 + (i % 3) * 0.42, t.y + Math.sin(a) * r], [1.7, 1.35, 1.7], [0, 0, 0.7, 0.9], KIND.leaves, { seed: rnd(i) }); }
        for (let i = 0; i < 26; i++) { const a = i * 2.399, up = rnd(i + 80), r = 1.95 - up * up * 1.1; lampsB.add([t.x + Math.cos(a) * r, 1.5 + up * 1.75, t.y + Math.sin(a) * r], [0.3, 0.38, 0.3], pick([[0, 0.35, 1, 0], [0, 0.85, 0.7, 0]] as Ink[], i), KIND.light, { glow: 1 }); }
      }
    }
  }

  /** Fill everything that moves or differs between worlds. */
  pose(s: Scene, time: number, big = 1) {
    const { mBox, mBoat, mPin, mBall } = this; for (const b of [mBox, mBoat, mPin, mBall]) b.clear();
    for (const [id, b] of Object.entries(BRIDGES)) {
      const gone = s.closed[id as keyof typeof BRIDGES] ?? 0, flat = b.from[1] === b.to[1], len = flat ? b.to[0] - b.from[0] : b.to[1] - b.from[1];
      for (let i = 0; i <= len; i++) {
        const x = b.from[0] + (flat ? i : 0), y = b.from[1] + (flat ? 0 : i), u = (i + 0.5) / (len + 1), arch = Math.sin(u * Math.PI) * Math.min(0.9, len * 0.13);
        const mid = 1 - Math.abs(u - 0.5) * 2, fall = Math.max(0, gone * 1.6 - (1 - mid) * 0.9), sink = Math.min(1, fall), sway = (rnd(i * 3 + x) - 0.5) * sink;
        const py = arch * (1 - sink) - sink * 0.42 + Math.sin(time * 1.3 + i) * 0.03 * sink, slope = Math.cos(u * Math.PI) * 0.32 * (1 - sink);
        mBox.add([x + sway * 0.9, py, y + sway * 0.7], [1.02, 0.26, 1.02], [0, 0.3, 0.32, 0], KIND.planks, { turn: sway * 2.2, roll: flat ? slope + sway : sway, tilt: flat ? sway : -slope + sway });
        if (sink < 0.4) for (const k of [-0.46, 0.46]) mBox.add([x + (flat ? 0 : k), py + 0.26, y + (flat ? k : 0)], flat ? [1, 0.14, 0.07] : [0.07, 0.14, 1], [0, 0.95, 0.4, 0], KIND.plain, { roll: flat ? slope : 0, tilt: flat ? 0 : -slope });
      }
    }
    const own = s.own ? 1 : 0;
    for (const t of s.trails) for (let i = 1; i < t.points.length; i++) {
      const a = t.points[i - 1]!, b = t.points[i]!, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); if (l < 0.02) continue;
      mBox.add([(a.x + b.x) / 2, DECK + 0.02, (a.y + b.y) / 2], [l + 0.16, 0.03, 0.14 * big], t.load ? [0, 0.1, 1, 0] : [0, 0.75, 0.05, 0], KIND.light, { turn: -Math.atan2(dy, dx), glow: 1, own });
    }
    for (const r of s.riders) {
      const k = 1.15 * big, bob = Math.abs(Math.sin(time * 9 + r.x * 3 + r.y * 5)) * 0.05, y = DECK + this.archAt(r.x, r.y), c = Math.cos(r.face) * 0.24 * k, d = Math.sin(r.face) * 0.24 * k;
      mBox.add([r.x, y + 0.02, r.y], [0.52 * k, 0.2 * k, 0.2 * k], [0, 0, 0, 0], KIND.light, { turn: r.face, glow: 1, own });
      mBox.add([r.x, y + 0.2 * k + bob, r.y], [0.22 * k, 0.34 * k, 0.22 * k], r.hired ? [0, 0.1, 0.1, 0.9] : [0, 1, 0.25, 0], KIND.light, { turn: r.face, glow: 1, own });
      mBall.add([r.x, y + 0.66 * k + bob, r.y], [0.24 * k, 0.24 * k, 0.24 * k], [0, 0.05, 0.1, 0], KIND.light, { glow: 1, own });
      if (r.load) mBox.add([r.x - c, y + 0.24 * k + bob, r.y + d], [0.26 * k, (0.14 + 0.1 * r.load) * k, 0.28 * k], [0, 0.2, 1, 0], KIND.light, { turn: r.face, glow: 1, own });
    }
    for (const w of s.waiting) { const h = (0.34 + w.heat * 0.3) * big, y = 2.15 + Math.sin(time * (2 + w.heat * 7) + w.x) * 0.06 * (1 + w.heat); mPin.add([w.x, y, w.y], [h, h * 1.35, h], [0, w.heat, 0.12 + w.heat * 0.5, 0], KIND.light, { glow: 1, own, turn: Math.PI / 4 }); }
    for (const [id, f] of Object.entries(FERRIES)) {
      const on = s.ferries[id as FerryId] ?? 0, u = on ? 0.5 - 0.5 * Math.cos(time * 0.55) : 0.05, x = f.from[0] + (f.to[0] - f.from[0]) * (0.1 + u * 0.8), y = f.from[1] + (f.to[1] - f.from[1]) * (0.1 + u * 0.8);
      if (!on) continue; const turn = -Math.atan2(f.to[1] - f.from[1], f.to[0] - f.from[0]);
      mBoat.add([x, -0.05, y], [2.5, 0.5, 1.15], [0, 0.95, 0.35, 0], KIND.plain, { turn, own }); mBox.add([x, 0.4, y], [1, 0.42, 0.72], [0, 0.05, 0.3, 0], KIND.walls, { turn, seed: 0.3, own });
      mBall.add([x, 1.0, y], [0.3, 0.3, 0.3], [0, 0.3, 1, 0], KIND.light, { glow: 1, own });
    }
    for (let i = 0; i < 9; i++) { // small boats that only drift about
      const [x, y] = [[13, 3], [22, 3], [30, 4], [15, 16], [35, 15], [48, 17], [16, 28], [33, 31], [9, 16]][i]!, a = time * 0.05 + i * 1.9;
      mBoat.add([x! + Math.cos(a) * 0.9, -0.08 + Math.sin(time + i) * 0.03, y! + Math.sin(a) * 0.6], [1.15, 0.26, 0.5], pick(ROOFS, i + 3), KIND.plain, { turn: a });
      mBall.add([x! + Math.cos(a) * 0.9, 0.4, y! + Math.sin(a) * 0.6], [0.17, 0.2, 0.17], [0, 0.35, 1, 0], KIND.light, { glow: 1 });
    }
    for (const b of [mBox, mBoat, mPin, mBall]) b.done();
  }

  private archAt(x: number, y: number) {
    const t = tileAt(Math.round(x), Math.round(y)); if (!t?.bridge) return 0;
    const b = BRIDGES[t.bridge], flat = b.from[1] === b.to[1], len = flat ? b.to[0] - b.from[0] : b.to[1] - b.from[1], u = ((flat ? x - b.from[0] : y - b.from[1]) + 0.5) / (len + 1);
    return Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) * Math.min(0.9, len * 0.13);
  }
}
