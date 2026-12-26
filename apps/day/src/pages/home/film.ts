import { applyShock, SAMPLES } from "day-rules";
import { arrange, bounds, draw, type Frame } from "../../land";
import { ease } from "../../land/draw";

const sample = SAMPLES[0]!;
const whole = sample.day;
const broken = applyShock(
  whole,
  sample.shocks.find((s) => s.key === "fever")!,
);
const span = bounds([whole, broken]);

/** The day stands there whole for as long as it takes to see it. Then the school calls. */
export function fallsApart({ brush, width, height, time, calm }: Frame) {
  const isPhone = width < 760;
  const w = isPhone ? Math.max(880, width * 1.3) : Math.min(width * 0.9, 1780);
  const land = {
    ...{ x: width * 0.5 + (isPhone ? 64 : 0), y: height * 0.548, w, angle: 0 },
    u: Math.min(w / 15.55, height * 0.258),
  };
  const progress = calm ? 1 : ease((time - 900) / 775);
  draw(brush, {
    ...{ land, model: arrange(land, progress ? broken : whole, { span }), progress: 1 },
    ...{ breakage: progress, flood: 1, clock: 720, onWalk: false },
  });
  return progress < 1;
}
