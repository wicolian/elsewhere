import "./legacy.css";
import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import type { Press } from "../town/press";

const PressContext = createContext<Press | null>(null);
export const usePress = () => use(PressContext);

/**
 * The sheet the whole site is printed on. There is one canvas under all the words, so any number of towns cost one
 * drawing, and a town can glide from one page to the next. It loads after the words, and a page without it still says
 * everything.
 */
export function Legacy({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [press, setPress] = useState<Press | null>(null);

  useEffect(() => {
    let made: Press | null = null;
    let gone = false;
    void import("../town/press").then(({ Press }) => {
      if (gone || !canvas.current) return;
      try {
        made = new Press(canvas.current);
      } catch {
        return; // no WebGL: the words and lists carry the page
      }
      made.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      made.start();
      setPress(made);
    });
    return () => {
      gone = true;
      made?.stop();
      setPress(null);
    };
  }, []);

  return (
    <div className="paper">
      <div className="sheetfeed" aria-hidden="true">
        <canvas ref={canvas} />
      </div>
      <PressContext value={press}>{children}</PressContext>
    </div>
  );
}
