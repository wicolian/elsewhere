import { useCallback, useEffect, useRef, useState } from "react";

const STEP = 5,
  STEP_MS = 170;
const isStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The hour everybody is looked at. The day plays once by itself, until somebody takes the hand. */
export function useWalk(from: number, until: number) {
  const [minute, setMinute] = useState(from),
    [playing, setPlaying] = useState(() => !isStill());
  useEffect(() => {
    if (!playing) return;
    const go = setInterval(() => !document.hidden && setMinute((m) => Math.min(until, m + STEP)), STEP_MS);
    return () => clearInterval(go);
  }, [playing, until]);
  useEffect(() => {
    if (minute >= until) setPlaying(false);
  }, [minute, until]);
  const walk = useCallback((to: number) => {
    setPlaying(false);
    setMinute(to);
  }, []);
  const play = () => {
    if (!playing && minute >= until) setMinute(from);
    setPlaying(!playing);
  };
  return { minute, walk, playing, play };
}

/** What a plan looked like a moment ago, while the next one is still on its way. */
export function useLast<T>(now: T | undefined, about: string | undefined): T | undefined {
  const last = useRef<T | undefined>(undefined);
  useEffect(() => {
    if (about === undefined) last.current = undefined;
    else if (now !== undefined) last.current = now;
  }, [now, about]);
  return about === undefined ? undefined : (now ?? last.current);
}
