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

export function dimensions(width: number, height: number, count: number, phone = false) {
  const mobile = width < 760;
  const dense = count > 9;
  const vertical = mobile && !phone;
  const w = phone ? Math.min(width * 0.94, mobile ? 660 : width * 0.58) : Math.min(width * 0.9, 1780);
  const u = mobile ? Math.min(46, width * 0.114) : Math.min(w / 15.54, height * 0.1);
  const length = vertical ? Math.max(361, count * 49 + 32, height - 438) : w;
  const depth = vertical ? length : phone ? Math.min(370, w * 0.235) : u * 3.92 + (dense ? 94 : 72);
  const land: Land = vertical
    ? { x: width * 0.287, y: depth / 2, w: length, u: Math.min(u, length / 9.6), angle: Math.PI / 2 }
    : { x: w * 0.5, y: phone ? depth * 0.59 : depth - u * 1.49, w, u: phone ? w / 15.54 : u, angle: 0 };
  return { width: vertical ? width : w, height: depth, land, vertical };
}

export function rowBox(width: number, height: number, n: number) {
  const mobile = width < 760;
  const line = mobile ? 158 : Math.min(136, Math.max(86, (height - 191) / Math.max(6, n)));
  const margin = mobile ? 20 : Math.max(20, width * 0.052);
  const names = mobile ? 0 : Math.min(width * 0.245, 325);
  const w = width - margin * 2 - names;
  const u = mobile ? Math.min(25, width / 17.9) : Math.min(line * 0.277, width / 32);
  const land: Land = { x: w / 2, y: line * (mobile ? 0.68 : 0.52), w, u, angle: 0 };
  return { names, line, w, land, mobile };
}
