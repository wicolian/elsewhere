import { applyShock, SAMPLES } from "day-rules";
import { fixes } from "virtual:examples";
import { arrange, bounds, draw, hourPos, place, type Frame, type Model } from "../../land";
import { ease } from "../../land/draw";
import { clamp } from "../../land/layout";
import { title } from "../day/captions";

const sample = SAMPLES[0]!;
const whole = sample.day;
const broken = applyShock(
  whole,
  sample.shocks.find((s) => s.key === "fever")!,
);
const span = bounds([whole, broken, ...fixes.map(({ day }) => day)]);
const NOON = 13.5 * 60;

/** Each step of the picture, and how long it stands there. The day is whole, it breaks, and then it is a planner's copy of it. */
export type Step = "whole" | "broken" | number;
export const LASTS = { whole: 1100, broken: 2200, fix: 2800 } as const;
const BREAKS_MS = 775,
  DRAINS_MS = 520,
  MOVES_MS = 620;

/** What is red says what it is, above its roof. */
function nameBroken(brush: CanvasRenderingContext2D, { land, stops }: Model, alpha: number) {
  const css = getComputedStyle(brush.canvas);
  brush.save();
  brush.font = `600 ${land.u < 70 ? 13 : 15}px ${css.fontFamily}`;
  brush.textAlign = "center";
  brush.lineJoin = "round";
  brush.lineWidth = 5;
  brush.globalAlpha = alpha;
  brush.strokeStyle = css.getPropertyValue("--paper");
  brush.fillStyle = css.getPropertyValue("--danger");
  for (const { t, pos, depth, height, drop, bad } of stops) {
    if (!bad) continue;
    const { x, y } = place(land, pos, depth);
    const top = y - height - 12 + drop;
    brush.strokeText(title(t), x, top);
    brush.fillText(title(t), x, top);
  }
  brush.restore();
}

/**
 * Paints one step, coming from the one before it. In a copy the world is grey, and only what this planner changes has colour,
 * like the dinner on the weekend above. `pan`: how far the street has moved, because a phone is too narrow for a whole day.
 */
export function filmOf(step: Step, before: Step | null, pan: (x: number) => void) {
  let started: number | null = null;
  return ({ brush, width, height, time, calm }: Frame) => {
    started ??= time;
    const past = calm ? Infinity : time - started;
    const isPhone = width < 760;
    const w = isPhone ? Math.max(880, width * 1.3) : Math.min(width * 0.9, 1780);
    const u = Math.min(w / 15.55, height * 0.258);
    const at = (x: number) => ({ x, y: height * 0.548, w, u, angle: 0 });
    const lookAt = (one: Step | null) => {
      if (!isPhone) return 0;
      const minute = typeof one === "number" ? fixes[one]!.at : NOON;
      return clamp(w / 2 - hourPos(at(0), span, minute), (width - w) / 2 - 12, (w - width) / 2 + 12);
    };
    const [from, to] = [lookAt(before ?? step), lookAt(step)];
    const drained = before === "broken" ? DRAINS_MS : 0;
    const moves = ease((past - drained) / MOVES_MS);
    const x = from + (to - from) * moves;
    pan(x);
    const land = at(width / 2 + x);
    const look = { clock: 720, onWalk: false };
    if (step === "whole" || step === "broken") {
      const breaks = step === "whole" ? 0 : ease(past / BREAKS_MS);
      const model = arrange(land, step === "whole" ? whole : broken, { span });
      draw(brush, { land, model, progress: 1, breakage: breaks, flood: 1, ...look });
      if (breaks) nameBroken(brush, model, breaks);
      return step === "broken" && breaks < 1;
    }
    if (past < drained) {
      const left = 1 - ease(past / drained);
      const model = arrange(land, broken, { span });
      draw(brush, { land, model, progress: 1, breakage: left, flood: left, ...look });
      nameBroken(brush, model, left);
      return true;
    }
    const copyOf = (one: number) => arrange(land, fixes[one]!.day, { span, real: broken });
    const prior =
      typeof before === "number"
        ? copyOf(before)
        : before === "broken"
          ? arrange(land, broken, { span, real: broken })
          : undefined;
    draw(brush, {
      ...{ land, model: copyOf(step), ...(prior && { prior }), progress: prior ? moves : 1 },
      ...{ breakage: 0, flood: 1, ...look },
    });
    return moves < 1;
  };
}
