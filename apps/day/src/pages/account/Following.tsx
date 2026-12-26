import { useEffect, useState } from "react";
import type { Sync } from "../../live/calendar";
import { ago } from "../../ui/when";

const TICK_MS = 15_000;
/** The first look takes a second or two. After this long, something is in the way. */
const PATIENCE_MS = 30_000;

/** Whether today and tomorrow follow the calendar, since when, and what happens to what you changed here. */
export function Following({ sync, onProblem }: { sync: Sync; onProblem(error: unknown): void }) {
  const { on, noRoom, turn } = sync;
  return (
    <div className="following">
      <label>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(event) => void turn(event.target.checked).catch(onProblem)}
        />
        <b>Keep today and tomorrow in sync</b>
      </label>
      {on && <Synced key={sync.syncedAt === null ? "first" : "again"} at={sync.syncedAt} />}
      <p>What you change here stays, and everything else follows your main calendar.</p>
      {on && noRoom && <p>{noRoom}</p>}
    </div>
  );
}

function Synced({ at }: { at: number | null }) {
  const [now, setNow] = useState(Date.now);
  const [since] = useState(now);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(tick);
  }, []);
  return (
    <p className="synced">
      {at !== null
        ? `Synced ${ago(at, now)}`
        : now - since < PATIENCE_MS
          ? "Syncing"
          : "Not synced yet. We keep trying."}
    </p>
  );
}
