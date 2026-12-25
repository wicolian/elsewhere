import * as THREE from "three";
import { PAPER, PLATES, hex, type Rgb } from "./inks";
import { BESIDE, GAP, PITCH, SINK, tallOf } from "./road";
import { plateFragment, plateVertex, pressFragment, pressVertex } from "./shaders";
import type { Stage } from "./stage";
import { HEIGHT } from "./places";
import { Town, placeOf } from "./town";

type Rect = { x: number; y: number; w: number; h: number };

export type Print = {
  /** where it belongs on the page. The page lays this out with ordinary css, and the print glides there */
  slot: HTMLElement;
  stage: Stage;
  /** the one ink of a copy */
  ink: string;
  /** 0 one ink, 1 full colour */
  full: number;
  /** full colour spreading from a point: x and y from 0 to 1, radius in css pixels */
  flood: [x: number, y: number, radius: number];
  density: number;
  /** how much of the top melts into the page, 0 to 1 */
  fade: number;
  /** later ones print on top */
  order: number;
  /** what it drifts to */
  to: { density: number; full: number };
  /** starts moving after this many seconds */
  wait: number;
  /** where it is now, measured from the top left of the page */
  rect: Rect | null;
  leaving: boolean;
};
export type Whereabouts = {
  width: number;
  height: number;
  things: Map<string, [number, number]>;
  hours: { minute: number; at: [number, number] }[];
  you: [number, number];
};
export type Wanted = Pick<Print, "slot" | "stage" | "ink"> &
  Partial<Pick<Print, "fade" | "order" | "wait">> & {
    full?: number;
    density?: number;
    /** peel off this print */ from?: string;
  };

const colour = (c: Rgb) => new THREE.Vector3(...c);
/** How far the canvas reaches past the screen, above and below, as a part of the screen. */
const SPARE = 0.4;
/** Milliseconds between two frames of a town where nothing changes. */
const AT_REST = 100;
/** Whatever a print looks different for. */
const looks = ({ rect, stage, ink, full, flood, density, fade, order }: Print) =>
  [rect!.x, rect!.y, rect!.w, rect!.h, stage.version, ink, full, ...flood, density, fade, order].join();

/** Draws any number of prints on one canvas. Each is a town for a different version of the day. */
export class Press {
  readonly prints = new Map<string, Print>();
  private gl: THREE.WebGLRenderer;
  private town: Town;
  private plates: THREE.ShaderMaterial;
  private ink: THREE.ShaderMaterial;
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  private sheet = new THREE.Scene();
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private targets = new Map<string, THREE.WebGLRenderTarget>();
  private frame = 0;
  private last = 0;
  private pace = 16;
  private easedAt = 0;
  private sharpness = 1;
  private top = 0;
  /** everything the last painted frame depended on, and when that was */
  private look = "";
  private paintedAt = 0;
  /** called after each drawn frame, for words that are pinned to the town */
  readonly afterFrame = new Set<() => void>();
  /** people who asked for less motion get prints that are simply there */
  calm = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.gl.autoClear = false;
    this.gl.setPixelRatio(1);
    this.plates = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: plateVertex,
      fragmentShader: plateFragment,
      blending: THREE.NoBlending,
      uniforms: { uRoad: { value: new THREE.Vector4() }, uStart: { value: 8 }, uTime: { value: 0 } },
    });
    this.town = new Town(this.plates);
    const inks = [PLATES.blue, PLATES.pink, PLATES.yellow, PLATES.teal].map((h) => colour(hex(h)));
    this.ink = new THREE.ShaderMaterial({
      vertexShader: pressVertex,
      fragmentShader: pressFragment,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.ZeroFactor,
      uniforms: {
        uPlates: { value: null },
        uOwn: { value: null },
        uRes: { value: new THREE.Vector2() },
        uGrain: { value: new THREE.Vector2() },
        uDpr: { value: 1 },
        uDot: { value: 4 },
        uScreen: { value: 0.6 },
        uSlip: { value: 1 },
        uInks: { value: inks },
        uSolo: { value: new THREE.Vector3() },
        uFull: { value: 1 },
        uFlood: { value: new THREE.Vector3() },
        uDensity: { value: 1 },
        uFade: { value: 0 },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ink);
    quad.frustumCulled = false;
    this.sheet.add(quad);
  }

  /** Put a print on the page, or tell one that is there where it belongs now. */
  place(id: string, wanted: Wanted): Print {
    const { from, full = 1, density = 1, ...rest } = wanted;
    const known = this.prints.get(id);
    if (known) return Object.assign(known, rest, { to: { full, density }, leaving: false });
    const source = from ? this.prints.get(from) : undefined;
    const rect = source?.rect ? { ...source.rect } : null;
    const print: Print = {
      ...{ fade: 0, order: 0, wait: 0 },
      ...rest,
      ...{
        full: source ? source.full : full,
        flood: [0.5, 0.5, 0],
        density: 0,
        to: { full, density },
        rect,
        leaving: false,
      },
    };
    this.prints.set(id, print);
    return print;
  }

  /** Take a print away. It fades, unless the page places it somewhere else in the same breath. */
  lift(id: string) {
    const print = this.prints.get(id);
    if (!print) return;
    print.leaving = true;
    print.to = { ...print.to, density: 0 };
  }

  start() {
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const gap = now - this.last;
      this.last = now;
      this.keepUp(now, gap);
      this.draw(now, Math.min(0.1, gap / 1000));
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    for (const target of this.targets.values()) target.dispose();
    this.gl.dispose();
  }

  /** A screen that cannot keep up gets fewer pixels and stays smooth. Never less than one per css pixel. */
  private keepUp(now: number, gap: number) {
    if (gap < 200) this.pace += (gap - this.pace) * 0.05;
    if (this.pace > 26 && now - this.easedAt > 1500 && this.density() > 1) {
      this.sharpness -= 0.25;
      this.easedAt = now;
    }
  }
  private density() {
    return Math.max(1, Math.min(window.devicePixelRatio, 2) * this.sharpness);
  }

  private aim(stage: Stage, aspect: number) {
    const c = this.camera;
    const { rows, straight } = stage.road;
    const half = Math.max(tallOf(rows) / 2, (straight / 2 + GAP / 2 + BESIDE) / aspect);
    [c.top, c.bottom, c.left, c.right] = [half, -half, -half * aspect, half * aspect];
    const middle = new THREE.Vector3(0, 0, SINK / Math.sin(PITCH));
    c.position.copy(middle).add(new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH)).multiplyScalar(120));
    c.up.set(0, 1, 0);
    c.lookAt(middle);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  /** Where the words go, as parts of the print from 0 to 1. Null while the print is still gliding to its place. */
  whereabouts(id: string): Whereabouts | null {
    const print = this.prints.get(id);
    if (!print?.rect || print.leaving) return null;
    const { offsetWidth: width, offsetHeight: height } = print.slot;
    if (Math.abs(print.rect.w - width) + Math.abs(print.rect.h - height) > 2) return null;
    const { stage } = print;
    this.aim(stage, width / height);
    const land = (x: number, y: number, z: number): [number, number] => {
      const v = new THREE.Vector3(x, y, z).project(this.camera);
      return [(v.x + 1) / 2, (1 - v.y) / 2];
    };
    const big = this.scale(width);
    const things = new Map<string, [number, number]>();
    for (const [key, actor] of stage.actors) {
      const { x, z } = placeOf(stage.road, actor);
      const tall = actor.state === "off" ? 0.3 : HEIGHT[actor.kind] * (actor.state === "later" ? 0.7 : 1);
      things.set(key, land(x, tall * big, z));
    }
    const hours: Whereabouts["hours"] = [];
    for (let minute = stage.road.start; minute <= stage.road.end; minute += 60) {
      const { x, z, back } = stage.road.at(minute);
      hours.push({ minute, at: land(x - back[0] * 1.35, 0, z - back[1] * 1.35) });
    }
    const you = stage.road.at(stage.you);
    return { width, height, things, hours, you: land(you.x, 1.6 * big, you.z) };
  }

  /** In a small print people and buildings are drawn larger, so they can still be told apart. */
  private scale(width: number) {
    return Math.min(1.5, Math.max(1.22, (30 * (this.camera.right - this.camera.left)) / width));
  }

  /**
   * The canvas is part of the page, so prints and their words scroll as one thing. Pinned to the screen instead, prints
   * trail behind on phones, which scroll without waiting for a script. It is taller than the screen and moves only when
   * the spare runs low.
   */
  private follow() {
    const page = this.canvas.parentElement!;
    const screen = window.innerHeight;
    const spare = screen * SPARE;
    const tall = Math.min(page.clientHeight, Math.round(screen + spare * 2));
    if (this.canvas.clientHeight !== tall) this.canvas.style.height = `${tall}px`;
    const seen = -page.getBoundingClientRect().top;
    const last = page.clientHeight - tall;
    const above = seen - this.top;
    const below = this.top + tall - (seen + screen);
    if ((above < spare / 2 && this.top > 0) || (below < spare / 2 && this.top < last) || this.top > last) {
      this.top = Math.round(Math.max(0, Math.min(last, seen - spare)));
      this.canvas.style.transform = `translateY(${this.top}px)`;
    }
  }

  private target(width: number, height: number) {
    const key = `${width}x${height}`;
    const known = this.targets.get(key);
    if (known) return known;
    if (this.targets.size > 16) {
      for (const old of this.targets.values()) old.dispose();
      this.targets.clear();
    }
    const made = new THREE.WebGLRenderTarget(width, height, { samples: 4, count: 2 });
    this.targets.set(key, made);
    return made;
  }

  draw(now: number, seconds: number) {
    this.follow();
    const { canvas } = this;
    const dpr = this.density();
    const [W, H] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)];
    if (!W || !H) return;
    const shown = this.move(seconds);
    const look = [W, H, this.top, ...shown.map(looks)].join();
    // A town where nothing changes only shifts its feet, and that takes few frames. Without motion it takes none.
    if (look !== this.look || (!this.calm && now - this.paintedAt >= AT_REST)) {
      this.paint(shown, now / 1000, W, H, dpr);
      this.look = look;
      this.paintedAt = now;
    }
    for (const tell of this.afterFrame) tell();
  }

  /** Everything goes a step on its way. What comes back is there to be seen, from the bottom up. */
  private move(seconds: number): Print[] {
    const page = this.canvas.parentElement!.getBoundingClientRect();
    const shown: Print[] = [];
    for (const [id, print] of [...this.prints].sort(([, a], [, b]) => a.order - b.order)) {
      if (print.wait > 0 && !this.calm) {
        print.wait -= seconds;
        continue;
      }
      if (print.leaving && print.density < 0.01) {
        this.prints.delete(id);
        continue;
      }
      this.drift(print, seconds, page);
      const { rect, stage } = print;
      if (!rect || rect.w < 8 || rect.h < 8) continue;
      if (this.calm) stage.settle(rect.w / rect.h);
      else {
        stage.shape(rect.w / rect.h);
        stage.step(seconds);
      }
      shown.push(print);
    }
    return shown;
  }

  private paint(shown: Print[], time: number, W: number, H: number, dpr: number) {
    const { gl, canvas } = this;
    if (canvas.width !== W || canvas.height !== H) gl.setSize(W, H, false);
    gl.setRenderTarget(null);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, W, H);
    gl.setClearColor(PAPER, 1);
    gl.clear();
    for (const print of shown) {
      const rect = print.rect!;
      const [w, h] = [Math.round(rect.w * dpr), Math.round(rect.h * dpr)];
      const [x, y] = [Math.round(rect.x * dpr), Math.round((rect.y - this.top) * dpr)];
      if (print.density <= 0.001 || x > W || y > H || x + w < 0 || y + h < 0) continue;
      this.print(print, time, dpr, [x, H - y - h, w, h]);
    }
  }

  private drift(print: Print, seconds: number, page: DOMRect) {
    const k = this.calm ? 1 : 1 - Math.exp(-seconds * 4.2);
    const ease = (from: number, to: number, near: number, k: number) =>
      Math.abs(to - from) < near ? to : from + (to - from) * k;
    print.density = ease(print.density, print.to.density, 0.002, k);
    print.full = ease(print.full, print.to.full, 0.002, k);
    if (!print.slot.isConnected) return;
    const r = print.slot.getBoundingClientRect();
    const goal = { x: r.left - page.left, y: r.top - page.top, w: r.width, h: r.height };
    if (!print.rect) print.rect = goal;
    const glide = this.calm ? 1 : 1 - Math.exp(-seconds * 6.5);
    for (const side of ["x", "y", "w", "h"] as const)
      print.rect[side] = ease(print.rect[side], goal[side], 0.5, glide);
  }

  private print(print: Print, time: number, dpr: number, [x, y, w, h]: [number, number, number, number]) {
    const { gl } = this;
    const { stage } = print;
    const wide = w / dpr;
    // drawn at the size it is going to have, so nothing is made anew while it glides
    const target = this.target(
      Math.round(print.slot.offsetWidth * dpr) || w,
      Math.round(print.slot.offsetHeight * dpr) || h,
    );
    this.aim(stage, w / h);
    this.town.build(stage, time, this.scale(wide));
    const plates = this.plates.uniforms;
    plates.uTime!.value = time;
    plates.uStart!.value = stage.road.start / 60;
    plates.uRoad!.value.set(stage.road.rows, stage.road.straight, GAP, stage.road.hour);
    gl.setRenderTarget(target);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(this.town.scene, this.camera);

    const ink = this.ink.uniforms;
    ink.uPlates!.value = target.textures[0];
    ink.uOwn!.value = target.textures[1];
    ink.uRes!.value.set(w, h);
    ink.uGrain!.value.set(print.order * 13.7, 3.1);
    ink.uDpr!.value = dpr;
    ink.uDot!.value = Math.max(2.4, Math.min(3.6, wide / 300));
    ink.uScreen!.value = wide < 520 ? 0.42 : 0.62;
    ink.uSlip!.value = Math.min(1.1, wide / 900);
    ink.uSolo!.value.set(...hex(print.ink));
    ink.uFull!.value = print.full;
    ink.uFlood!.value.set(print.flood[0], 1 - print.flood[1], print.flood[2]);
    ink.uDensity!.value = print.density;
    ink.uFade!.value = print.fade;
    gl.setRenderTarget(null);
    gl.setViewport(x, y, w, h);
    gl.setScissor(x, y, w, h);
    gl.setScissorTest(true);
    gl.render(this.sheet, this.flat);
    gl.setScissorTest(false);
  }
}
