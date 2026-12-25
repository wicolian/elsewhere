import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import type { Press, Print } from "../press/press";
import type { Scene } from "../press/model";
import type { Rect } from "./layout";

export const place = (r: Rect, delay = 0, jump = false): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h || undefined, ...(jump ? { transitionDuration: "0ms", transitionDelay: "0ms" } : { transitionDelay: `${delay}ms` }) });

type Props = { press: Press | null; id: string; rect: Rect; delay?: number; jump?: boolean; order: number; ink: string; scene: (now: number) => Scene; start: Partial<Print>; to: NonNullable<Print["to"]> };

/** An empty box on the page that the press fills with a print. Moving the box moves the print. */
export function Slot({ press, id, rect, delay = 0, jump, order, ink, scene, start, to }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!press || !box.current) return;
    press.prints.set(id, { slot: box.current, scene, ink, order, full: 1, flood: [0.5, 0.5, 0], density: 1, zoom: 1, look: [25, 16], flash: 0, ...start });
    return () => { press.prints.delete(id); };
  }, [press, id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const p = press?.prints.get(id); if (!p) return;
    p.scene = scene; p.ink = ink; p.order = order; p.size = [rect.w, rect.h];
  });
  const goal = JSON.stringify(to);
  useEffect(() => { const p = press?.prints.get(id); if (p) p.to = { ...to, at: performance.now() + delay }; }, [press, id, goal, delay]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={box} className="slot" style={place(rect, delay, jump)} aria-hidden="true" />;
}
