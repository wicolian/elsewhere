import { useQuery } from "convex/react";
import { useState } from "react";
import { useLocation } from "wouter";
import { api } from "../../../convex/_generated/api";
import { server } from "../../live/account";
import type { Given } from "../New";
import { Copies } from "./Copies";
import { DAY, START } from "./pitch";

/** Whoever reads "AI" here gets one: it is only said while a model can be reached. */
function Planners() {
  const status = useQuery(api.ask.planners);
  return (
    <>
      {status?.earlier && !status.live
        ? "Eight planners can replay a previous AI run."
        : `Eight ${status?.live ? "AI " : ""}planners. Nothing changes until you pick one.`}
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
      <div className="again">
        <h2 id="promise">{DAY.title}</h2>
        <p>{DAY.lead}</p>
      </div>
      <Copies />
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
        <p>{server ? <Planners /> : "Eight planners work in your browser."}</p>
      </div>
    </section>
  );
}
