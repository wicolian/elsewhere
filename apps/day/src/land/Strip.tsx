import type { Day } from "day-rules";
import { useRef } from "react";
import { Canvas } from "./Canvas";
import { draw, ease } from "./draw";
import { arrange, type Look, type Model } from "./layout";

type Props = Look & { day: Day; className?: string; label?: string; minute?: number };

/** Give the canvas a width and height in CSS. With real set, only changes take paint. */
export function Strip({ day, real, span, changed, broken, ghosts, minute, className, label }: Props) {
  const previous = useRef<{ model: Model; before?: Model; started: number }>(undefined);
  return (
    <Canvas
      className={className}
      label={label}
      paint={({ width, height, brush, time, calm }) => {
        const old = previous.current;
        const w = width * 0.955,
          u = Math.min(w / 15.55, height * 0.263);
        const land = { x: width / 2, y: height * 0.587, w, u, angle: 0 };
        const model = arrange(land, day, { real, span, changed, broken, ghosts });
        const current = old?.model.day === day ? old : { model, before: old?.model, started: time };
        previous.current = current;
        const progress = calm || !current.before ? 1 : ease((time - current.started) / 420);
        draw(brush, {
          model,
          land,
          prior: current.before,
          progress,
          breakage: progress,
          flood: 1,
          clock: minute ?? 720,
          onWalk: minute !== undefined,
        });
        return progress < 1;
      }}
    />
  );
}
