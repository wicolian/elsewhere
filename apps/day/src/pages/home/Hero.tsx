import { useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { api } from "../../../convex/_generated/api";
import { server } from "../../live/account";
import { useVoice } from "../../live/speech/useVoice";
import { visitor } from "../../live/visitor";
import type { Given } from "../New";
import { Dad, lineOf } from "../weekend/Dad";
import { sayLine } from "../weekend/side";
import { Copies } from "./Copies";
import { DAY, NEXT } from "./pitch";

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
/** Dad again, for whoever comes by. He says it when somebody can see him, and out loud when they want to hear it. */
function DadCalls() {
  const place = useRef<HTMLDivElement>(null);
  const [isSeen, see] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && see(true), {
      threshold: 0.7,
    });
    watch.observe(place.current!);
    return () => watch.disconnect();
  }, []);
  const voice = useVoice();
  const [isLoud, setLoud] = useState(false);
  return (
    <div className="dad-calls" ref={place}>
      <Dad
        key={String(isSeen)}
        {...lineOf("fever")}
        {...{ n: 0, next: null, lean: 0, voice, isAsked: false, isLoud, setLoud }}
        isUnasked
        rings
        aloud={() => sayLine("fever", visitor())}
      />
    </div>
  );
}

/** The second half of the front page: the same family, and a day that falls apart. One button, and the school calls. */
export function Hero() {
  const [, go] = useLocation();
  const [text, set] = useState("");
  function start() {
    const said = text.trim();
    go("/new", said ? { state: { said, start: true } satisfies Given } : {});
  }
  return (
    <section className="hero" aria-labelledby="promise">
      <DadCalls />
      <div className="again">
        <h2 id="promise">{DAY.title}</h2>
        <p>{DAY.lead}</p>
      </div>
      <Copies />
      <div className="entry">
        <Link className="go" href={NEXT.href} onClick={NEXT.onClick}>
          {NEXT.says}
        </Link>
        <p>{server ? <Planners /> : "Eight planners work in your browser."}</p>
        {server && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start();
            }}
          >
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
              <button className="secondary">Use my day</button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
