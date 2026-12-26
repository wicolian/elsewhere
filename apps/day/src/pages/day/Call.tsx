import { applyShock, SAMPLES } from "day-rules";
import { useEffect, useMemo, useState } from "react";
import { redIn } from "../../land";
import { ReadDay } from "./ReadDay";
import { begin } from "../../live/speech/useVoice";
import { fetchLine, Talk, wordsOf } from "./Talk";
import { useSlowly } from "./slowly";
import { count } from "./words";
import { pickedUp, putDown } from "../home/pitch";

/** Whoever has heard why sees the button count down. Any touch stops it. Everybody else goes on when they want to. */
const LOOK_S = 14,
  LINGERS_MS = 1500;

/** Where the call is. The page keeps it, so that it goes on when the browser takes over from a server that has no day. */
export function useCall(rings: boolean) {
  const [at, go] = useState<"rings" | "talks" | "breaks" | "over">(() =>
    !rings ? "over" : pickedUp() ? "talks" : "rings",
  );
  useEffect(putDown, []);
  const [isHeard, hear] = useState(false);
  return { at, go, isHeard, hear };
}
export type Calling = ReturnType<typeof useCall>;

/**
 * How the sample begins: the day is fine, the phone rings, and then it is not. The phone rings until somebody answers or
 * skips it. The eight are at work behind it all this time, so nobody waits for them twice.
 */
export function Call({ call, ready, done }: { call: Calling; ready: boolean; done(): void }) {
  const { at, go, isHeard, hear } = call;
  const parent = SAMPLES[0]!;
  const day = useMemo(
    () => (at === "breaks" ? applyShock(parent.day, parent.shocks[0]!) : parent.day),
    [at, parent],
  );
  useEffect(() => void fetchLine("school").catch(() => {}), []);
  const left = useSlowly(at === "breaks" && isHeard && ready ? LOOK_S : null, done);
  const broken = at === "breaks";
  return (
    <main className={"after call " + (broken ? "answered broken" : "replying")}>
      <div className="day-heading" aria-live="polite">
        <h1>{broken ? "Leo has a fever." : "It’s 8:41. Today is the big pitch."}</h1>
        <p>
          {broken
            ? `He needs you at home, so ${count(redIn(day)).toLowerCase()} things no longer work.`
            : "Tonight is Jo’s birthday."}
        </p>
      </div>
      {broken && !isHeard && <Missed />}
      <ReadDay day={day} view={broken ? "kept" : "phone"} />
      {broken ? (
        <div className="ways-out">
          <button className="go" onClick={done} disabled={!ready}>
            {ready ? "See eight ways out" : "Eight planners are on it"}
            {ready && left !== null && <span className="left">in {left}</span>}
          </button>
        </div>
      ) : (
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
                    <button
                      className="go"
                      onClick={() => {
                        begin();
                        go("talks");
                      }}
                    >
                      Answer
                    </button>
                    <button className="quiet" onClick={() => go("breaks")}>
                      Skip the call
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <Talk
                    line="school"
                    lingers={LINGERS_MS}
                    done={() => {
                      hear(true);
                      go("breaks");
                    }}
                  />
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

/** What the school said, for whoever did not hear it. */
function Missed() {
  const [isOpen, open] = useState(false);
  if (isOpen)
    return (
      <div className="missed open">
        <Talk line="school" lingers={null} done={() => {}} />
      </div>
    );
  return (
    <button
      type="button"
      className="missed"
      aria-label="Play the missed call from Leo’s school"
      onClick={() => open(true)}
    >
      <span className="who">
        <img src="/talk/school.webp" alt="" width="480" height="480" />
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 5.5v13l11-6.5z" />
        </svg>
      </span>
      <span>
        <b>Missed call from Leo’s school</b>
        <span>“{wordsOf("school")}”</span>
      </span>
    </button>
  );
}
