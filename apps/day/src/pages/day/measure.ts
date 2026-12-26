import { useLayoutEffect, useState } from "react";
import type { Land } from "../../land";

export function useSize() {
  const measure = () => ({ width: window.innerWidth, height: window.innerHeight });
  const [box, set] = useState(measure);
  useLayoutEffect(() => {
    function resize() {
      set(measure());
    }
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return box;
}

export function dimensions(width: number, height: number, count: number, phone = false, talks = false) {
  const mobile = width < 760;
  const dense = count > 9;
  const vertical = mobile && !phone;
  const w = phone ? Math.min(width * 0.94, mobile ? 660 : width * 0.58) : Math.min(width * 0.9, 1780);
  const u = mobile ? Math.min(46, width * 0.114) : Math.min(w / 15.54, height * 0.1);
  // Where a planner talks at the bottom of a phone, the day ends above that.
  const length = vertical ? Math.max(361, count * 49 + 32, height - (talks ? 486 : 438)) : w;
  const depth = vertical ? length : phone ? Math.min(370, w * 0.235) : u * 3.92 + (dense ? 94 : 72);
  const land: Land = vertical
    ? { x: width * 0.287, y: depth / 2, w: length, u: Math.min(u, length / 9.6), angle: Math.PI / 2 }
    : { x: w * 0.5, y: phone ? depth * 0.59 : depth - u * 1.49, w, u: phone ? w / 15.54 : u, angle: 0 };
  return { width: vertical ? width : w, height: depth, land, vertical };
}

/** The street of the plan on top: as wide as its card. */
export function topBox(width: number) {
  const mobile = width < 760;
  const margin = mobile ? 20 : Math.max(20, width * 0.052);
  const w = width - margin * 2 - (mobile ? 24 : 56);
  const u = mobile ? Math.min(24, w / 14.6) : Math.min(58, w / 17);
  // On a phone the names of who helps go below the street, each with a line of its own.
  const line = u * 3.3 + (mobile ? 30 : 0);
  const land: Land = { x: w / 2, y: u * (mobile ? 2.18 : 1.85), w, u, angle: 0 };
  return { names: 0, line, w, land, mobile };
}

export function rowBox(width: number, height: number, n: number) {
  const mobile = width < 760;
  // Four short lines stand next to a street. On a phone the street is there once the row is opened.
  const line = mobile ? 112 : Math.min(140, Math.max(126, (height - 191) / Math.max(5, n)));
  const margin = mobile ? 20 : Math.max(20, width * 0.052);
  const names = mobile ? 0 : Math.min(width * 0.28, 390);
  const w = width - margin * 2 - names;
  const u = mobile ? Math.min(25, width / 17.9) : Math.min(line * 0.25, width / 34);
  const land: Land = { x: w / 2, y: line * (mobile ? 0.5 : 0.52), w, u, angle: 0 };
  return { names, line, w, land, mobile };
}
