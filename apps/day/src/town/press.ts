import * as THREE from "three";
import { PAPER, PLATES, hex, type Rgb } from "./inks";
import { BESIDE, GAP, PITCH, SINK, tallOf } from "./road";
import { plateFragment, plateVertex, pressFragment, pressVertex } from "./shaders";
import type { Stage } from "./stage";
import { Town } from "./town";

export type Print = {
  /** where it goes on the page. Read every frame, so the page can animate it */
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
  /** the size to draw at while the slot is still growing or shrinking */
  size?: [width: number, height: number];
  /** what it drifts to */
  to?: { density?: number; full?: number };
};

const colour = (c: Rgb) => new THREE.Vector3(...c);
/** How far the canvas reaches past the screen, above and below, as a part of the screen. */
const SPARE = 0.4;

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
  /** called after each drawn frame, for words that are pinned to the town */
  onFrame: (() => void) | null = null;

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

  /** Where a point of the town lands inside its print, from 0 to 1. For words and taps. */
  locate(print: Print, x: number, y: number, z: number): [number, number] {
    this.aim(print.stage, print.slot.offsetWidth / Math.max(1, print.slot.offsetHeight));
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return [(v.x + 1) / 2, (1 - v.y) / 2];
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
    const { gl, canvas } = this;
    const dpr = this.density();
    const [W, H] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)];
    if (!W || !H) return;
    if (canvas.width !== W || canvas.height !== H) gl.setSize(W, H, false);
    gl.setRenderTarget(null);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, W, H);
    gl.setClearColor(PAPER, 1);
    gl.clear();
    const home = canvas.getBoundingClientRect();
    for (const print of [...this.prints.values()].sort((a, b) => a.order - b.order)) {
      drift(print, seconds);
      const r = print.slot.getBoundingClientRect();
      const [w, h] = [Math.round(r.width * dpr), Math.round(r.height * dpr)];
      const [x, y] = [Math.round((r.left - home.left) * dpr), Math.round((r.top - home.top) * dpr)];
      if (w < 8 || h < 8 || print.density <= 0.001) continue;
      print.stage.shape(w / h);
      print.stage.step(seconds);
      if (x > W || y > H || x + w < 0 || y + h < 0) continue;
      this.print(print, now / 1000, dpr, [x, H - y - h, w, h]);
    }
    this.onFrame?.();
  }

  private print(print: Print, time: number, dpr: number, [x, y, w, h]: [number, number, number, number]) {
    const { gl } = this;
    const { stage } = print;
    const wide = w / dpr;
    const target = print.size
      ? this.target(Math.round(print.size[0] * dpr), Math.round(print.size[1] * dpr))
      : this.target(w, h);
    this.aim(stage, w / h);
    const unit = wide / (this.camera.right - this.camera.left);
    this.town.build(stage, time, Math.min(1.5, Math.max(1.22, 30 / unit)));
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

function drift(print: Print, seconds: number) {
  if (!print.to) return;
  const k = 1 - Math.exp(-seconds * 4.2);
  const ease = (from: number, to: number) => (Math.abs(to - from) < 0.002 ? to : from + (to - from) * k);
  if (print.to.density !== undefined) print.density = ease(print.density, print.to.density);
  if (print.to.full !== undefined) print.full = ease(print.full, print.to.full);
}
