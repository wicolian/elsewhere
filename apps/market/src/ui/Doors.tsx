import { useState, type PointerEvent } from "react";
import { HOMES } from "market-sim";
import type { Press } from "../press/press";
import type { Rect } from "./layout";
import { Pinned } from "./Pinned";

type Home = (typeof HOMES)[number];
const REACH = 1.5;

/** Lets anybody in the city point at a house and have dinner sent there. */
export function Doors({ press, rect, onOrder }: { press: Press | null; rect: Rect; onOrder: (home: string) => void }) {
  const [home, setHome] = useState<Home | null>(null);
  const under = (e: PointerEvent): Home | null => {
    const box = e.currentTarget.getBoundingClientRect(), at = press?.tileUnder("real", (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height, 0.8);
    if (!at) return null;
    let near: Home | null = null, best = REACH;
    for (const h of HOMES) { const far = Math.hypot(h.x - at[0], h.y - at[1]); if (far < best) { best = far; near = h; } }
    return near;
  };
  return <>
    <div className="doors" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, cursor: home ? "pointer" : "default" }}
      onPointerMove={(e) => { if (e.pointerType === "mouse") setHome(under(e)); }} onPointerLeave={(e) => { if (e.pointerType === "mouse") setHome(null); }}
      onPointerUp={(e) => {
        const at = under(e);
        // A finger has no hover, so the first tap points and the second one orders.
        if (at && (e.pointerType === "mouse" || at === home)) { onOrder(at.id); setHome(null); } else setHome(at);
      }} />
    {home && <Pinned press={press} print="real" x={home.x} y={home.y} up={1.7} className="door">Send dinner here</Pinned>}
  </>;
}
