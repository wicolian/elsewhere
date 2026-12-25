import { applyShock, SAMPLES, type Day } from "day-rules";
import { arrange, bounds, draw, type Frame, type Land } from "../../land";
import { ease } from "../../land/draw";
import { generation } from "../../land/toys";
import { moveLand } from "../../land/layout";

const sample = SAMPLES[0]!;
export const whole = sample.day;
export const broken = applyShock(
  whole,
  sample.shocks.find((s) => s.key === "fever")!,
);
const span = bounds([whole, broken]);

/** Each small world moves on its own clock. Reuse a finished row while the
 * others change, with a fresh exposure when another sprite arrives. */
export function projection(days: Day[]) {
  const prints = new Map<number, { image: HTMLCanvasElement; stamp: string }>();
  return function paint({ brush, width, height, time, calm }: Frame) {
    const phone = width < 760;
    const w = phone ? Math.max(880, width * 1.3) : Math.min(width * 0.9, 1780);
    const u = Math.min(w / 15.55, height * 0.258);
    const land = { x: width * 0.5 + (phone ? 64 : 0), y: height * 0.548, w, u, angle: 0 };
    const original = arrange(land, whole, { span });
    const line = height * 0.113;
    const small: Land = {
      x: width / 2,
      y: height * 0.52,
      w: Math.min(0.9 * width, line * 27),
      u: line * 0.302,
      angle: 0,
    };
    const shrink = calm ? 0 : ease((time - 1650) / 460) * (1 - ease((time - 4340) / 440));
    const spread = calm ? 0 : ease((time - 2100) / 465) * (1 - ease((time - 3900) / 450));
    const crack = calm ? 0 : ease((time - 760) / 385) * (1 - ease((time - 1590) / 410));
    const phase = shrink > 0 ? "copies" : crack > 0 ? "broken" : "whole";
    if (brush.canvas.dataset.phase !== phase) brush.canvas.dataset.phase = phase;
    if (spread > 0) {
      const scale = brush.getTransform().a;
      const tall = Math.ceil(line * 1.52);
      for (let i = 0; i < 8; i++) {
        const progress = ease((time - 2280 - i * 126) / 490) * (1 - ease((time - 3830) / 500));
        const stamp = [width, height, generation, progress, scale].join(":");
        let print = prints.get(i);
        if (print?.stamp !== stamp) {
          const image = print?.image ?? document.createElement("canvas");
          if (image.width !== brush.canvas.width || image.height !== Math.ceil(tall * scale)) {
            image.width = brush.canvas.width;
            image.height = Math.ceil(tall * scale);
          }
          const context = image.getContext("2d")!;
          context.setTransform(scale, 0, 0, scale, 0, 0);
          context.clearRect(0, 0, width, tall);
          const at = { ...small, y: line * 0.89 };
          const model = arrange(at, days[i] ?? broken, { span, real: broken });
          draw(context, {
            model,
            land: at,
            progress,
            prior: original,
            breakage: 0,
            flood: 1,
            clock: 720,
            onWalk: false,
          });
          print = { image, stamp };
          prints.set(i, print);
        }
        brush.drawImage(print.image, 0, small.y + (i - 3.5) * line * spread - line * 0.89, width, tall);
      }
    } else {
      if (crack > 0) {
        // A close crop on a phone still needs to show both edges of the tear.
        const gaps = phone ? [[0.39, 0.605] as const] : [[0.217, 0.42] as const, [0.466, 0.622] as const];
        original.damage = gaps.map(([a, b]) => [a * w, b * w]);
        for (const stop of original.stops)
          stop.bad = crack > 0.38 && original.damage.some(([a, b]) => stop.pos > a && stop.pos < b);
      }
      original.copy = shrink > 0.6;
      const at = moveLand(land, small, shrink);
      const expose = (context: CanvasRenderingContext2D) =>
        draw(context, {
          land: at,
          model: original,
          progress: 1,
          breakage: crack,
          flood: 1,
          clock: 720,
          onWalk: false,
          dramatic: true,
        });
      // During the pause on either side of the fracture, the whole set is still.
      if (!calm && time < 1750 && shrink === 0 && (crack === 0 || crack === 1)) {
        const id = crack === 1 ? -2 : -1;
        const stamp = [width, height, generation, brush.canvas.width].join(":");
        let saved = prints.get(id);
        if (saved?.stamp !== stamp) {
          const image = document.createElement("canvas");
          image.width = brush.canvas.width;
          image.height = brush.canvas.height;
          const context = image.getContext("2d")!;
          context.setTransform(brush.getTransform());
          expose(context);
          saved = { image, stamp };
          prints.set(id, saved);
        }
        brush.drawImage(saved.image, 0, 0, width, height);
      } else expose(brush);
    }
    if (time >= 4800) prints.clear();
    return !calm && time < 4800;
  };
}
