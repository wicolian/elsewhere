import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { onPaint } from "./toys";

export type Frame = {
  brush: CanvasRenderingContext2D;
  width: number;
  height: number;
  time: number;
  calm: boolean;
};

type Props = {
  /** Return true only while something is still moving. */
  paint(frame: Frame): boolean;
  className?: string;
  style?: CSSProperties;
  label?: string;
};

/** Animations run on visible time. Still frames redraw only on a resize, input or a new toy. */
export function Canvas({ paint, className = "", style, label }: Props) {
  const node = useRef<HTMLCanvasElement>(null);
  const redraw = useRef<() => void>(() => {});
  const latest = useRef(paint);
  useLayoutEffect(() => {
    latest.current = paint;
    redraw.current();
  }, [paint]);
  useLayoutEffect(() => {
    const canvas = node.current!;
    const brush = canvas.getContext("2d");
    if (!brush) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false,
      frame = 0,
      elapsed = 0,
      previous = performance.now();
    function request() {
      if (visible && !document.hidden && !frame) frame = requestAnimationFrame(tick);
    }
    function tick(now: number) {
      frame = 0;
      if (!visible || document.hidden || !brush) return;
      const width = canvas.clientWidth,
        height = canvas.clientHeight;
      if (!width || !height) return;
      elapsed += Math.max(0, now - previous);
      previous = now;
      const scale = Math.min(devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
      }
      brush.setTransform(scale, 0, 0, scale, 0, 0);
      brush.clearRect(0, 0, width, height);
      if (latest.current({ brush, width, height, time: elapsed, calm: reduced.matches })) request();
    }
    const resume = () => {
      previous = performance.now();
      request();
    };
    const inView = new IntersectionObserver(
      ([entry]) => {
        visible = !!entry?.isIntersecting;
        resume();
      },
      { rootMargin: "240px" },
    );
    const resize = new ResizeObserver(request);
    inView.observe(canvas);
    resize.observe(canvas);
    document.addEventListener("visibilitychange", resume);
    reduced.addEventListener("change", request);
    const stop = onPaint(request);
    redraw.current = request;
    return () => {
      visible = false;
      cancelAnimationFrame(frame);
      inView.disconnect();
      resize.disconnect();
      stop();
      document.removeEventListener("visibilitychange", resume);
      reduced.removeEventListener("change", request);
    };
  }, []);
  return (
    <canvas
      ref={node}
      className={"land " + className}
      style={style}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={!label}
    />
  );
}
