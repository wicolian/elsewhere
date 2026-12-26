import { useQuery } from "convex/react";
import { TEMPERS } from "day-rules";
import { useState } from "react";
import { useLocation } from "wouter";
import { api } from "../../../convex/_generated/api";
import { Canvas } from "../../land";
import { server } from "../../live/account";
import type { Given } from "../New";
import { Mugshot } from "../day/Crew";
import { fallsApart } from "./film";
import { HEADLINE, PITCH, START } from "./pitch";

function Planners() {
  const status = useQuery(api.ask.planners);
  return (
    <>
      {!status || status.live
        ? PITCH
        : status.earlier
          ? "Eight planners can replay a previous AI run."
          : "Eight planners try it out. Nothing changes until you pick one."}
    </>
  );
}
/** The second thing on the front page, right after the weekend with Dad: a whole day, and somebody's own. */
export function Hero() {
  const [, go] = useLocation();
  const [text, set] = useState("");
  function start() {
    if (!text.trim()) go(START.href);
    else go("/new", { state: { said: text.trim(), start: true } satisfies Given });
  }
  return (
    <section className="hero" aria-labelledby="promise">
      <h2 id="promise">
        {HEADLINE[0]}
        <br />
        {HEADLINE[1]}
      </h2>
      <div className="film">
        <Canvas paint={fallsApart} label="One call from school, and half of the day is red." />
        <div className="scale" aria-hidden="true">
          {["8 am", "10", "12 pm", "2", "4", "6", "8", "10 pm"].map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>
      <div className="entry">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          {server && (
            <>
              <label htmlFor="words">What’s on your calendar?</label>
              <div className="compose">
                <textarea
                  rows={1}
                  id="words"
                  maxLength={1200}
                  placeholder="Dentist at 10, pitch at 11:30, school pickup at 3…"
                  value={text}
                  onChange={(e) => set(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      start();
                    }
                  }}
                />
                <button className="go">{text.trim() ? "Use my day" : START.says}</button>
              </div>
            </>
          )}
          {!server && <button className="go">{START.says}</button>}
        </form>
        <div className="faces" aria-hidden="true">
          {TEMPERS.map(({ key }) => (
            <Mugshot of={key} key={key} />
          ))}
        </div>
        <p>{server ? <Planners /> : "Eight planners work in your browser."}</p>
      </div>
    </section>
  );
}
