import * as THREE from "three";
import { HEIGHT, TILES, WIDTH } from "market-sim";
import { City } from "./city";
import { PAPER, PLATES, hex, type Rgb } from "./inks";
import { emptyScene, type Scene } from "./model";
import { plateFragment, plateVertex, pressFragment, pressVertex } from "./shaders";

export type Print = {
  /** where it goes on the page; read every frame so the page can animate it */
  slot: HTMLElement;
  scene: (now: number) => Scene;
  ink: string;
  /** 0 one ink, 1 full colour */ full: number;
  /** ink spreading from a point: x and y from 0 to 1, radius in css pixels */ flood: [number, number, number];
  density: number; order: number;
  /** zoom 1 shows the whole city; look is the tile in the middle */ zoom: number; look: [number, number];
  flash: number;
  /** draw at this size in css pixels while the slot is still growing or shrinking */ size?: [number, number];
  /** values the print drifts to, after `at` */ to?: { density?: number; full?: number; zoom?: number; look?: [number, number]; at?: number };
};

const YAW = 0.44, PITCH = 0.72;
/** The smallest frame that holds every tile, measured along the screen. */
const FIT = (() => {
  const c = Math.cos(YAW), s = Math.sin(YAW), sp = Math.sin(PITCH), u = TILES.map((t) => t.x * c - t.y * s), v = TILES.map((t) => (t.x * s + t.y * c) * sp);
  const u0 = Math.min(...u), u1 = Math.max(...u), v0 = Math.min(...v), v1 = Math.max(...v), mu = (u0 + u1) / 2, mv = (v0 + v1) / 2 / sp;
  return { halfW: (u1 - u0) / 2 + 1.6, halfH: (v1 - v0) / 2 + 2.2, middle: [mu * c + mv * s, mv * c - mu * s] as [number, number] };
})();
export const MIDDLE = FIT.middle;
const v3 = (c: Rgb) => new THREE.Vector3(...c);
/** How far the canvas reaches past the screen, above and below, as a part of the screen. */
const SPARE = 0.4;

/** Draws any number of prints on one canvas. Each is the same city in a different state. */
export class Press {
  readonly prints = new Map<string, Print>();
  private gl: THREE.WebGLRenderer; private city: City; private plates: THREE.ShaderMaterial; private ink: THREE.ShaderMaterial;
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400); private page = new THREE.Scene(); private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private targets = new Map<string, THREE.WebGLRenderTarget>(); private raf = 0; private last = 0; private before = 0;
  private pace = 16; private eased = 0; private sharp = 1; private top = 0;

  constructor(private canvas: HTMLCanvasElement, private opts: { dpr?: number; fps?: number } = {}) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
    this.gl.autoClear = false; this.gl.setPixelRatio(1);
    this.plates = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: plateVertex, fragmentShader: plateFragment, blending: THREE.NoBlending, side: THREE.DoubleSide,
      uniforms: { uLamps: { value: null }, uSize: { value: new THREE.Vector2(WIDTH, HEIGHT) }, uTime: { value: 0 }, uStorm: { value: 0 }, uFlash: { value: 0 } } });
    this.city = new City(this.plates); this.plates.uniforms.uLamps!.value = this.city.lamps;
    this.ink = new THREE.ShaderMaterial({ vertexShader: pressVertex, fragmentShader: pressFragment, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      uniforms: { uPlates: { value: null }, uOwn: { value: null }, uRes: { value: new THREE.Vector2() }, uOrigin: { value: new THREE.Vector2() }, uDpr: { value: 1 }, uDot: { value: 4 },
        uInks: { value: [PLATES.blue, PLATES.pink, PLATES.yellow, PLATES.teal].map((h) => v3(hex(h))) }, uSolo: { value: new THREE.Vector3() }, uFull: { value: 1 },
        uFlood: { value: new THREE.Vector3() }, uStorm: { value: 0 }, uTime: { value: 0 }, uDensity: { value: 1 }, uSlip: { value: 1 }, uScreen: { value: 0.6 } } });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ink); quad.frustumCulled = false; this.page.add(quad);
  }

  start() {
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      if (now - this.last < 1000 / (this.opts.fps ?? 60) - 2) return;
      this.keepUp(now, now - this.last); this.last = now; this.draw(now);
    };
    this.raf = requestAnimationFrame(loop);
  }
  /** A screen that cannot keep up gets fewer pixels and stays smooth. Never less than one per css pixel. */
  private keepUp(now: number, gap: number) {
    if (gap < 200) this.pace += (gap - this.pace) * 0.05;
    if (this.pace > 26 && now - this.eased > 1500 && this.dpr() > 1) { this.sharp -= 0.25; this.eased = now; }
  }
  private dpr() { return Math.max(1, Math.min(this.opts.dpr ?? window.devicePixelRatio, 2) * this.sharp); }
  stop() { cancelAnimationFrame(this.raf); for (const t of this.targets.values()) t.dispose(); this.gl.dispose(); }

  /** Fit the whole city in the frame, then zoom. */
  private aim(aspect: number, zoom: number, look: [number, number]) {
    const c = this.camera, sp = Math.sin(PITCH), h = Math.max(FIT.halfH, FIT.halfW / aspect) / zoom; c.top = h; c.bottom = -h; c.left = -h * aspect; c.right = h * aspect;
    const at = new THREE.Vector3(look[0], 0, look[1]), dir = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), sp, Math.cos(YAW) * Math.cos(PITCH));
    c.position.copy(at).addScaledVector(dir, 120); c.up.set(0, 1, 0); c.lookAt(at); c.updateProjectionMatrix();
  }

  /** Where a tile lands inside a print, from 0 to 1. For labels and taps. */
  locate(id: string, x: number, y: number, up = 0): [number, number] | null {
    const p = this.prints.get(id); if (!p) return null; const r = p.slot.getBoundingClientRect(); if (!r.width) return null;
    this.aim(r.width / r.height, p.zoom, p.look); this.camera.updateMatrixWorld(); const v = new THREE.Vector3(x, up, y).project(this.camera); return [(v.x + 1) / 2, (1 - v.y) / 2];
  }

  /** The other way round: the tile under a point of a print, for something `up` above the ground. */
  tileUnder(id: string, u: number, v: number, up = 0): [number, number] | null {
    const p = this.prints.get(id); if (!p) return null;
    this.aim(p.slot.offsetWidth / p.slot.offsetHeight, p.zoom, p.look); this.camera.updateMatrixWorld();
    const at = new THREE.Vector3(u * 2 - 1, 1 - v * 2, 0).unproject(this.camera), dir = new THREE.Vector3(0, 0, -1).transformDirection(this.camera.matrixWorld), t = (up - at.y) / dir.y;
    return [at.x + dir.x * t, at.z + dir.z * t];
  }

  /**
   * The canvas is part of the page, so prints and their captions scroll as one thing. Pinned to the screen instead, prints trail
   * behind on phones, which scroll without waiting for a script. It is taller than the screen and moves only when the spare runs low.
   */
  private follow() {
    const page = this.canvas.parentElement!, screen = window.innerHeight, spare = screen * SPARE, tall = Math.min(page.clientHeight, Math.round(screen + spare * 2));
    if (this.canvas.clientHeight !== tall) this.canvas.style.height = `${tall}px`;
    const seen = -page.getBoundingClientRect().top, last = page.clientHeight - tall, above = seen - this.top, below = this.top + tall - (seen + screen);
    if ((above < spare / 2 && this.top > 0) || (below < spare / 2 && this.top < last) || this.top > last) {
      this.top = Math.round(Math.max(0, Math.min(last, seen - spare)));
      this.canvas.style.transform = `translateY(${this.top}px)`;
    }
  }

  draw(now: number) {
    this.follow();
    const { gl, canvas } = this, dpr = this.dpr(), W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (!W || !H) return; if (canvas.width !== W || canvas.height !== H) gl.setSize(W, H, false);
    const time = now / 1000, home = canvas.getBoundingClientRect(), k = 1 - Math.exp(-Math.min(0.1, time - this.before) * 4.2); this.before = time;
    gl.setRenderTarget(null); gl.setScissorTest(false); gl.setViewport(0, 0, W, H); gl.setClearColor(PAPER, 1); gl.clear();
    for (const p of this.prints.values()) if (p.to && now >= (p.to.at ?? 0)) {
      const { density, full, zoom, look } = p.to, ease = (a: number, b: number) => (Math.abs(b - a) < 0.002 ? b : a + (b - a) * k);
      if (density !== undefined) p.density = ease(p.density, density); if (full !== undefined) p.full = ease(p.full, full);
      if (zoom !== undefined) p.zoom = ease(p.zoom, zoom); if (look) p.look = [ease(p.look[0], look[0]), ease(p.look[1], look[1])];
    }
    for (const p of [...this.prints.values()].sort((a, b) => a.order - b.order)) {
      const r = p.slot.getBoundingClientRect(), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr), x = Math.round((r.left - home.left) * dpr), y = Math.round((r.top - home.top) * dpr);
      if (w < 8 || h < 8 || p.density <= 0.001 || x > W || y > H || x + w < 0 || y + h < 0) continue;
      const s = p.scene(now) ?? emptyScene(), pu = this.plates.uniforms, iu = this.ink.uniforms;
      const tw = p.size ? Math.round(p.size[0] * dpr) : w, th = p.size ? Math.round(p.size[1] * dpr) : h, key = `${tw}x${th}`;
      let target = this.targets.get(key);
      if (!target) { if (this.targets.size > 24) { for (const t of this.targets.values()) t.dispose(); this.targets.clear(); } target = new THREE.WebGLRenderTarget(tw, th, { samples: 4, count: 2 }); this.targets.set(key, target); }
      this.city.pose(s, time, Math.min(2.3, Math.max(1, 1200 / (r.width * p.zoom)))); pu.uTime!.value = time; pu.uStorm!.value = s.storm; pu.uFlash!.value = p.flash;
      this.aim(w / h, p.zoom, p.look);
      gl.setRenderTarget(target); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(this.city.scene, this.camera);
      gl.setRenderTarget(null); gl.setViewport(x, H - y - h, w, h); gl.setScissor(x, H - y - h, w, h); gl.setScissorTest(true);
      iu.uPlates!.value = target.textures[0]; iu.uOwn!.value = target.textures[1]; iu.uRes!.value.set(w, h); iu.uOrigin!.value.set(p.order * 13.7, 3.1); iu.uDpr!.value = dpr; iu.uSolo!.value.set(...hex(p.ink));
      iu.uFull!.value = p.full; iu.uFlood!.value.set(p.flood[0], 1 - p.flood[1], p.flood[2]); iu.uStorm!.value = s.storm; iu.uTime!.value = time; iu.uDensity!.value = p.density;
      iu.uDot!.value = Math.max(2.4, Math.min(3.6, r.width / 300)); iu.uScreen!.value = r.width < 520 ? 0.42 : 0.62; iu.uSlip!.value = Math.min(1.1, r.width / 900);
      gl.render(this.page, this.flat); gl.setScissorTest(false);
    }
  }
}
