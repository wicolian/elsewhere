import type { Land, Cut } from "./layout";
import type { Brush } from "./draw";
export function ellipse(
  c: Brush,
  x: number,
  y: number,
  r: number,
  h: number,
  color: string | CanvasGradient,
) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, r, h, 0, 0, Math.PI * 2);
  c.fill();
}

export function ground(
  c: Brush,
  l: Land,
  h: number,
  cuts: Cut[],
  offset: (p: number) => number,
  drop: number,
  breakage: number,
  ink: number,
  flood: number,
  full: boolean,
) {
  const { u, w } = l;
  const tiny = u < 42;
  const hue = (color: string, white: string, warning: string, mode: number) => [color, white, warning][mode]!;

  function rect(
    x: number,
    y: number,
    width: number,
    height: number,
    r: number,
    fill: string | CanvasGradient,
  ) {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, width, height, r);
    c.fill();
  }
  const side = (tiny ? 0.246 : 0.289) * u;
  function slab(a: number, b: number, down: boolean) {
    if (b - a < 1) return;
    c.save();
    c.translate(l.x, l.y);
    c.rotate(l.angle);
    const mid = (a + b) / 2;
    c.translate(offset(mid) - w / 2, down ? breakage * drop * u : 0);
    const fault = down && breakage > 0.2;
    const crag = [0, 0.07, -0.055, 0.035, -0.036, 0.06, -0.086, 0.05, 0];
    function edge(x: number, sign: number) {
      if (x === 0 || x === w) {
        c.lineTo(x, sign * h);
        return;
      }
      crag.forEach((n, i) => {
        c.lineTo(x + (sign > 0 ? n : crag[8 - i]!) * u, (-0.8 + (1.64 * i) / 8) * h * sign);
      });
    }
    const left = a === 0 ? -u : a,
      right = b === w ? w + u : b;
    c.beginPath();
    c.moveTo(left, -h);
    c.lineTo(right, -h);
    if (b === w) c.lineTo(right, h);
    else {
      edge(b, 1);
      c.lineTo(b, h);
    }
    c.lineTo(left, h);
    if (a !== 0) edge(a, -1);
    else c.lineTo(left, -h);
    c.closePath();
    c.clip();
    // Cast plaster base, buffed edge and recessed roadway.
    const r = 0.286 * u;
    const base = () => c.roundRect(0, -h * 0.5, w, h, r);
    c.fillStyle = "#fff";
    c.shadowColor = "rgba(48,39,25,.28)";
    c.shadowBlur = u * 0.325;
    c.shadowOffsetX = u * 0.087;
    c.shadowOffsetY = u * 0.26;
    rect(1, -h * 0.5 + side, w - 2, h, r, "#d4d0c5");
    c.shadowBlur = u * 0.094;
    c.shadowOffsetY = u * 0.078;
    c.shadowColor = "rgba(39,32,18,.26)";
    rect(1, -h * 0.5 + side * 0.94, w - 2, h, r, "#cdc8bc");
    c.shadowColor = "transparent";
    const edgeTone = c.createLinearGradient(0, 0, w, 0);
    for (const [x, s] of [
      [0, "#e0ded5"],
      [0.013, "#cfcdc4"],
      [0.96, "#cdcac0"],
      [0.994, "#bab6ae"],
      [1, "#ada9a3"],
    ] as const)
      edgeTone.addColorStop(x, s);
    rect(0, -h * 0.5 + side * 0.92, w, h, r, fault ? "#c45434" : edgeTone);
    rect(0, -h * 0.5 + side * 0.72, w, h, r, fault ? "#dc6849" : "#e7e4da");
    rect(0, -h * 0.5 + 0.041 * u, w, h, r, fault ? "#ffad8b" : "#faf8ef");
    c.beginPath();
    base();
    c.clip();
    function top(mode: number) {
      const tone = (a: string, b: string, s: string) => hue(a, b, s, mode);
      rect(0, -h * 0.5, w, h, 0, tone("#dfebbd", "#f5f4ef", "#ffbc97"));
      rect(0, -h * 0.326, w, h * 0.826, 0, tone("#f1e9d7", "#eeede8", "#ffad89"));
      rect(0, h * 0.099, w, h * 0.025, 0, tone("#d5cdbc", "#dddbd6", "#f78a5c"));
      rect(0, h * 0.122, w, h * 0.225, 0, tone("#adb6b8", "#d7d6d2", "#e66945"));
      rect(0, h * 0.341, w, h * 0.018, 0, tone("#f9f7e8", "#faf9f5", "#ffc09d"));
      const space = 0.348 * u;
      for (let x = 0.163 * u; x < w; x += space) rect(x, h * 0.227, u * 0.17, u * 0.029, 0.01 * u, "#fffcf4");
      for (let i = 0; i < 4; i++) {
        const x = (0.167 + i * 0.233) * w;
        for (let j = 0; j < 5; j++) rect(x, h * (0.144 + 0.04 * j), 0.174 * u, h * 0.021, 0, "#fffcf0");
      }
      rect(0, h * 0.421, w, h * 0.086, 0, tone("#bdd594", "#e6e6df", "#ffb392"));
      if (!tiny)
        for (let j = 0; j < 22; j++) {
          const p = ((j + 0.31) * w) / 22;
          ellipse(c, p, -0.365 * h, 0.342 * u, 0.198 * u, tone("#cae19c", "#ebeae4", "#ffc8a8"));
        }
    }
    top(fault ? 2 : ink);
    if (full && flood < 1 && flood > 0) {
      c.save();
      c.beginPath();
      c.rect(0, -h, w * flood, h * 2);
      c.clip();
      top(0);
      c.restore();
    }
    c.restore();
  }
  const divide = [0, ...cuts.flat(), w];
  for (let i = 1; i < divide.length; i++) slab(divide[i - 1]!, divide[i]!, i % 2 === 0);
}
