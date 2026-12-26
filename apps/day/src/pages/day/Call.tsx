import { applyShock, SAMPLES } from "day-rules";
import { useEffect, useMemo, useState } from "react";
import { ReadDay } from "./ReadDay";
import { fetchLine, Talk } from "./Talk";

const RINGS_MS = 9000,
  LOOK_MS = 2700;

/**
 * How the sample begins: the day is fine, the phone rings, and then it is not. The eight are at work behind it all this
 * time, so nobody waits for them twice. Whoever does not pick up hears about it anyway.
 */
export function Call({ ready, done }: { ready: boolean; done(): void }) {
  const [at, go] = useState<"rings" | "talks" | "breaks">("rings");
  const [looked, look] = useState(false);
  const parent = SAMPLES[0]!;
  const day = useMemo(
    () => (at === "breaks" ? applyShock(parent.day, parent.shocks[0]!) : parent.day),
    [at, parent],
  );
  useEffect(() => void fetchLine("school").catch(() => {}), []);
  useEffect(() => {
    if (at === "talks") return;
    const wait = setTimeout(
      () => (at === "rings" ? go("breaks") : look(true)),
      at === "rings" ? RINGS_MS : LOOK_MS,
    );
    return () => clearTimeout(wait);
  }, [at]);
  useEffect(() => {
    if (looked && ready) done();
  }, [looked, ready, done]);
  const broken = at === "breaks";
  return (
    <main className={"after call " + (broken ? "answered broken" : "replying")}>
      <div className="day-heading" aria-live="polite">
        <h1>{broken ? "Leo has a fever." : "It’s 8:41. Today is the big pitch."}</h1>
        <p>{broken ? "Your day fell apart. Eight planners are on it." : "Tonight is Jo’s birthday."}</p>
      </div>
      <ReadDay day={day} view={broken ? "kept" : "phone"} />
      {!broken && (
        <section className="phones" aria-label="Your phone">
          <div className="device">
            <div className="glass">
              <i className="speaker" />
              {at === "rings" ? (
                <>
                  <div className="caller">
                    <img src="/talk/school.webp" alt="" width="480" height="480" />
                    <h2>Leo’s school</h2>
                    <p>is calling</p>
                  </div>
                  <div className="decide">
                    <button className="go" onClick={() => go("talks")}>
                      Answer
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <Talk line="school" done={() => go("breaks")} />
                  <div className="decide">
                    <button className="quiet" onClick={() => go("breaks")}>
                      Hang up
                    </button>
                  </div>
                </>
              )}
              <i className="handle" />
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
