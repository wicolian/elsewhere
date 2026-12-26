import { useEffect, useRef, useState } from "react";

/** Whatever somebody does while they read. A mouse that only lies there is nothing. */
const TOUCHES = ["pointerdown", "touchstart", "wheel", "scroll", "keydown"] as const;

/**
 * Goes on by itself, slowly, and says on the button in how many seconds. The first touch, scroll or key stops it for good:
 * then somebody is reading, and only their tap goes on. `seconds` null: not yet, or not at all.
 */
export function useSlowly(seconds: number | null, go: () => void): number | null {
  const [left, count] = useState<number | null>(null);
  const [isStopped, stop] = useState(false);
  const end = useRef(go);
  useEffect(() => void (end.current = go));
  useEffect(() => {
    if (seconds === null) return;
    const halt = () => stop(true);
    // The page has just jumped to its top. That was us.
    const listen = setTimeout(() => {
      for (const touch of TOUCHES) window.addEventListener(touch, halt, { passive: true, capture: true });
    }, 120);
    return () => {
      clearTimeout(listen);
      for (const touch of TOUCHES) window.removeEventListener(touch, halt, { capture: true });
    };
  }, [seconds]);
  useEffect(() => {
    if (seconds === null || isStopped) return count(null);
    let still = seconds;
    count(still);
    const every = setInterval(() => {
      // Nobody looks at it.
      if (document.hidden) return;
      still--;
      count(still);
      if (still > 0) return;
      clearInterval(every);
      end.current();
    }, 1000);
    return () => clearInterval(every);
  }, [seconds, isStopped]);
  return left;
}
