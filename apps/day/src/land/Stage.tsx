import { createContext, use, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { Canvas } from "./Canvas";
import { Scene, type Entry } from "./scene";

class Cast extends Scene {
  redraw = () => {};
}
const Context = createContext<Cast | null>(null);
function Backdrop({ scene }: { scene: Cast }) {
  const [, refresh] = useReducer((n) => n + 1, 0);
  useLayoutEffect(() => {
    scene.redraw = refresh;
    window.addEventListener("scroll", refresh, { passive: true });
    window.addEventListener("resize", refresh);
    // Words that come or go above a street push it, and its own box does not change by that.
    const page = new ResizeObserver(refresh);
    page.observe(document.body);
    return () => {
      page.disconnect();
      scene.redraw = () => {};
      window.removeEventListener("scroll", refresh);
      window.removeEventListener("resize", refresh);
    };
  }, [scene]);
  return <Canvas className="backdrop" paint={(frame) => scene.paint(frame)} />;
}

export function Stage({ children }: { children: ReactNode }) {
  const [scene] = useState(() => new Cast());
  useLayoutEffect(() => scene.redraw());
  return (
    <Context value={scene}>
      <Backdrop scene={scene} />
      {children}
    </Context>
  );
}

/** The same id in a different slot moves the original strip instead of painting a second one. */
export function useTrack(entry: Omit<Entry, "node">) {
  const scene = use(Context);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!scene || !ref.current) return;
    const node = ref.current;
    scene.slots.set(entry.id, { ...entry, node });
    scene.redraw();
    const observer = new ResizeObserver(() => scene.redraw());
    observer.observe(node);
    return () => {
      observer.disconnect();
      scene.slots.delete(entry.id);
      scene.redraw();
    };
  }, [scene, entry]);
  return ref;
}
