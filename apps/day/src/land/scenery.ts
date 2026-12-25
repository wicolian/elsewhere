import type { Land, Model } from "./layout";
type Add = (name: string, position: number, depth: number, size: number) => void;
export function scenery(m: Model, l: Land, h: number, add: Add) {
  const { w, u } = l,
    vertical = l.angle > 1,
    tiny = u < 42,
    k = w / m.land.w;
  const anchors = m.stops.map((p) => p.pos * k);
  const near = (p: number) => Math.min(...anchors.map((a) => Math.abs(p - a))) / u;
  const ntrees = vertical ? 18 : tiny ? 28 : 32;
  for (let i = 0; i < ntrees; i++) {
    const p = ((i + 0.5) / ntrees) * w;
    const gap = near(p);
    if (
      gap < (vertical ? 0.85 : 0.44) ||
      (vertical && m.stops.some((s) => p > s.pos * k - s.height - 10 && p < s.pos * k + 19))
    )
      continue;
    const j = (i * 7 + 4) % 13;
    if (tiny && i % 3 === 2) continue;
    add(
      "tree" + [0, 3, 1, 0, 2, 4, 3, 0][i % 8],
      p,
      -h * (0.34 + 0.024 * (j % 4)),
      (0.375 + (0.38 * j) / 12) * (vertical ? 0.81 : 1) * u,
    );
    if (!tiny && i % 2 === 0) add("hedge", p - 0.14 * u, -h * 0.32, 0.92 * u);
  }
  if (!vertical) {
    for (let i = 0; i < 14; i++) {
      const p = ((i + 0.34) * w) / 14;
      if (i % 3 !== 2 && i !== 3 && i !== 10) add("hedge", p, h * 0.398, (0.674 + ((i * 3) % 5) * 0.092) * u);
      if (i % 3 === 0 && i !== 9) add("lamp", p + 0.19 * u, h * 0.379, u * 0.45);
      if (!tiny && near(p) > 1.02 && p < w - 1.73 * u) {
        if (i % 2) add("bench", p, h * 0.015, 0.574 * u);
        else add("tree" + (i % 5), p, h * 0.022, 0.624 * u);
      }
    }
    for (const [i, p] of [0.091, 0.363, 0.68, 0.923].entries())
      add("car" + (i % 3), p * w, h * 0.246, u * (tiny ? 0.46 : 0.56));
  } else for (let i = 0; i < 4; i++) add("car" + (i % 3), ((i + 0.3) * w) / 4, h * 0.232, 0.37 * u);
  return near;
}
