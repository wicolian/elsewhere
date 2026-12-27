import { useEffect, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import type { Plan } from "../../live/types";

/** All eight at once. Anything else in `?see=` is the key of one plan, and nothing there is the day itself. */
export const EIGHT = "eight";

type State = { steps?: number } | null;
const depth = (see: string | null) => (see === null ? 0 : see === EIGHT ? 1 : 2);

/**
 * What you are looking at is part of the address. So Back goes one step back and not out of the day, and a page that is
 * loaded again shows what it showed. `isComing`: the next eight are on their way, so you stay where you are.
 */
export function useSee(plans: Plan[] | null, isComing: boolean) {
  const [path, go] = useLocation();
  const search = useSearch();
  const see = new URLSearchParams(search).get("see");

  /** The browser takes a moment to go back. Until it has, a second one would lead out of the day. */
  const left = useRef({ see, at: -GOES_BACK_MS });
  const look = (at: string | null) => {
    if (left.current.see === see && performance.now() - left.current.at < GOES_BACK_MS) return;
    const { steps = 0 } = (history.state as State) ?? {};
    const up = depth(see) - depth(at);
    // The way out is the way in, backwards. Somebody who came in by a link has no way in to go back.
    if (up > 0 && steps >= up) {
      left.current = { see, at: performance.now() };
      return history.go(-up);
    }
    const next = new URLSearchParams(search);
    if (at) next.set("see", at);
    else next.delete("see");
    const query = next.toString();
    // What the page before this one handed over stays with the day.
    const state = { ...(history.state as State), steps: up > 0 ? steps : steps + 1 };
    go(path + (query && `?${query}`), { state, replace: up > 0 });
  };

  // Plans belong to one round of eight. When that is over, there is nothing to look at but the day, or the next eight.
  const had = useRef(false);
  const isOver = had.current && plans === null;
  useEffect(() => {
    if (plans) had.current = true;
    if (!isOver || see === null) return;
    const wait = setTimeout(
      () => look(see === EIGHT ? null : EIGHT),
      see === EIGHT ? (isComing ? COMING_MS : NEXT_ROUND_MS) : 0,
    );
    return () => clearTimeout(wait);
  });
  return [see, look] as const;
}

/** This long the next eight may take to appear before we take you back to the day. */
const NEXT_ROUND_MS = 600,
  GOES_BACK_MS = 1000,
  COMING_MS = 25_000;
