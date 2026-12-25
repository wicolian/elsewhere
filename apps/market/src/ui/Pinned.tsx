import { useEffect, useRef, type ReactNode } from "react";
import type { Press } from "../press/press";

type Props = { press: Press | null; print: string; x: number; y: number; up?: number; className?: string; children: ReactNode };

/** Room between the words and the side of the page. */
const EDGE = 8;

/** Words that stay over one place in a print while the camera moves. */
export function Pinned({ press, print, x, y, up = 1.6, className = "", children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!press) return;
    let frame = 0;
    const follow = () => {
      const at = press.locate(print, x, y, up), slot = press.prints.get(print)?.slot, el = box.current;
      if (at && slot && el) {
        const inside = at[0] > 0.02 && at[0] < 0.98 && at[1] > 0.04 && at[1] < 0.98;
        const x = slot.offsetLeft + at[0] * slot.offsetWidth, half = (el.firstElementChild as HTMLElement).offsetWidth / 2 + EDGE;
        const nudge = Math.max(half - x, 0) + Math.min(document.documentElement.clientWidth - half - x, 0);
        el.style.transform = `translate(${x}px, ${slot.offsetTop + at[1] * slot.offsetHeight}px)`;
        el.style.setProperty("--nudge", `${nudge}px`);
        el.style.visibility = inside ? "visible" : "hidden";
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [press, print, x, y, up]);
  return <div ref={box} className={`pinned ${className}`}><div>{children}</div></div>;
}
