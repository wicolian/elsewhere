// What minute of the day it is while a page stays open. A query is not run again because time has passed, so the minute in
// its answer stands still. Here it moves, by the clock of the server: this device may be wrong about the time, and what
// is still a problem at that minute has to be the same on both sides.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { minuteOf } from "../../convex/minute";

const MINUTE = 60_000;
/** So often a page that stays open says so again. It costs a write each time, and a day goes only after two days. */
const AGAIN_MS = 60 * MINUTE;

/**
 * Says that somebody has the day open, when it opens and once in a while as long as it can be seen. `here` answers with the
 * time on the server. The minute is null until it has.
 */
export function useMinute(here: (() => Promise<number>) | null, midnight: number | undefined): number | null {
  const ahead = useAhead(here);
  const everyMinute = useCallback(
    (tick: () => void) => {
      if (ahead === null || midnight === undefined) return () => {};
      let next: ReturnType<typeof setTimeout>;
      const wait = () => {
        const gone = (Date.now() + ahead - midnight) % MINUTE;
        next = setTimeout(() => (tick(), wait()), gone < 0 ? -gone : MINUTE - gone);
      };
      wait();
      // A phone that was asleep has missed a few.
      document.addEventListener("visibilitychange", tick);
      return () => {
        clearTimeout(next);
        document.removeEventListener("visibilitychange", tick);
      };
    },
    [ahead, midnight],
  );
  return useSyncExternalStore(everyMinute, () =>
    ahead === null || midnight === undefined ? null : minuteOf(midnight, Date.now() + ahead),
  );
}

/** How far the clock of the server is ahead of ours. */
function useAhead(here: (() => Promise<number>) | null): number | null {
  const [ahead, setAhead] = useState<number | null>(null);
  useEffect(() => {
    if (!here) return;
    let said = -Infinity,
      isOver = false;
    const say = () => {
      if (document.hidden || Date.now() - said < AGAIN_MS) return;
      said = Date.now();
      here().then(
        (now) => !isOver && setAhead(now - Date.now()),
        // Nobody has to hear of it. The next minute tries again.
        () => (said = -Infinity),
      );
    };
    say();
    const again = setInterval(say, MINUTE);
    document.addEventListener("visibilitychange", say);
    return () => {
      isOver = true;
      clearInterval(again);
      document.removeEventListener("visibilitychange", say);
    };
  }, [here]);
  return ahead;
}
