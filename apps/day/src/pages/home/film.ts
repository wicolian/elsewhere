import { applyShock, SAMPLES, type Day } from "day-rules";
import { arrange, bounds, draw, type Frame, type Land } from "../../land";
import { ease } from "../../land/draw";
import { moveLand } from "../../land/layout";

const sample = SAMPLES[0]!;
export const whole = sample.day;
export const broken = applyShock(
  whole,
  sample.shocks.find((s) => s.key === "fever")!,
);
const span = bounds([whole, broken]);

/** A single moving camera keeps the hours lined up as the copies separate. */
export function film({ brush, width, height, time, calm }: Frame, days: Day[]) {
  const phone = width < 760;
  const w = phone ? Math.max(880, width * 1.3) : Math.min(width * 0.9, 1780);
  const u = Math.min(w / 15.55, height * 0.258);
  const land = { x: width * 0.5 + (phone ? 64 : 0), y: height * 0.548, w, u, angle: 0 };
  const original = arrange(land, whole, { span });
  const spread = calm ? 0 : ease((time - 1750) / 830) * (1 - ease((time - 3950) / 790));
  const crack = calm ? 0 : ease((time - 760) / 385) * (1 - ease((time - 1670) / 420));
  const phase = spread > 0 ? "copies" : crack > 0 ? "broken" : "whole";
  if (brush.canvas.dataset.phase !== phase) brush.canvas.dataset.phase = phase;
  if (spread > 0) {
    const line = height * 0.113;
    const size = Math.min(0.9 * width, line * 27);
    for (let i = 0; i < 8; i++) {
      const end: Land = {
        x: width / 2,
        y: height * 0.52 + (i - 3.5) * line,
        w: size,
        u: line * 0.302,
        angle: 0,
      };
      const at = moveLand(land, end, spread);
      const progress = ease((time - 2210 - i * 125) / 515) * (1 - ease((time - 4100) / 626));
      const model = arrange(end, days[i] ?? broken, { span, real: broken });
      draw(brush, {
        model,
        land: at,
        progress,
        prior: original,
        breakage: 0,
        flood: 1,
        clock: 720,
        onWalk: false,
      });
    }
  } else {
    if (crack > 0) {
      // A close crop on a phone still needs to show both edges of the tear.
      const gaps = phone ? [[0.39, 0.605] as const] : [[0.217, 0.42] as const, [0.466, 0.622] as const];
      original.damage = gaps.map(([a, b]) => [a * w, b * w]);
      for (const stop of original.stops)
        stop.bad = crack > 0.38 && original.damage.some(([a, b]) => stop.pos > a && stop.pos < b);
    }
    draw(brush, {
      land,
      model: original,
      progress: 1,
      breakage: crack,
      flood: 1,
      clock: 720,
      onWalk: false,
      dramatic: true,
    });
  }
  return !calm && time < 4800;
}
