import { useCallback, useEffect, useState, type RefObject } from "react";
import { Press } from "../press/press";

export function useSize() {
  const read = () => ({ width: document.documentElement.clientWidth, height: window.innerHeight });
  const [size, setSize] = useState(read);
  useEffect(() => {
    const changed = () => setSize(read());
    changed();
    addEventListener("resize", changed);
    return () => removeEventListener("resize", changed);
  }, []);
  return size;
}

/** The real height of an element, so prints are laid out around the words and never over them. */
export function useHeight(guess: number): [number, (el: HTMLElement | null) => (() => void) | undefined] {
  const [height, setHeight] = useState(guess);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const watch = new ResizeObserver(() => setHeight(Math.ceil(el.offsetHeight)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [height, ref];
}

export function usePress(canvas: RefObject<HTMLCanvasElement | null>) {
  const [press, setPress] = useState<Press | null>(null), [broken, setBroken] = useState(false);
  useEffect(() => {
    if (!canvas.current) return;
    try {
      const made = new Press(canvas.current);
      made.start();
      setPress(made);
      return () => { made.stop(); setPress(null); };
    } catch { setBroken(true); }
  }, [canvas]);
  return { press, broken };
}

/** True until `ms` after the page opened. */
export function useOpening(ms: number) {
  const [opening, setOpening] = useState(true);
  useEffect(() => { const timer = setTimeout(() => setOpening(false), ms); return () => clearTimeout(timer); }, [ms]);
  return opening;
}
