import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** This long after the last move over the list somebody may still be about to tap it. */
const CHOOSING_MS = 1500;

/**
 * Our pick appears above the list while somebody may be reading the list. Then the page moves with it, so that every row
 * stays under the finger, and a button leads up to the pick. For somebody who only watches, the pick is simply there.
 */
export function useStill(hasPick: boolean) {
  const rows = useRef<HTMLElement>(null);
  const touched = useRef(-Infinity);
  const was = useRef<{ top: number; hadPick: boolean }>(undefined);
  const [isAway, leave] = useState(false);
  useLayoutEffect(() => {
    const row = rows.current?.querySelector(".plan-row");
    if (!row) return;
    const top = row.getBoundingClientRect().top + window.scrollY;
    const before = was.current;
    was.current = { top, hadPick: hasPick };
    if (!before || before.hadPick || !hasPick) return;
    const isChoosing =
      window.scrollY > 8 ||
      performance.now() - touched.current < CHOOSING_MS ||
      !!rows.current?.querySelector(":focus-visible");
    if (!isChoosing) return;
    window.scrollBy({ top: top - before.top, behavior: "instant" });
    leave(true);
  });
  useEffect(() => {
    if (!isAway) return;
    const look = () => {
      const pick = document.querySelector(".day .best")?.getBoundingClientRect();
      if (!pick || pick.bottom > window.innerHeight / 3) leave(false);
    };
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [isAway]);
  const touch = () => {
    touched.current = performance.now();
  };
  const up = () => {
    leave(false);
    window.scrollTo({
      top: 0,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  return { list: { ref: rows, onPointerMove: touch, onPointerDown: touch }, isAway, up };
}
