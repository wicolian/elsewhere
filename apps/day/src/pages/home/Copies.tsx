// The picture of the second half: a day falls apart, and then each of the eight shows what it would change, in a copy.
import { fixes } from "virtual:examples";
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "../../land";
import { isCalm } from "../day/films";
import { Mugshot } from "../day/Crew";
import { filmOf, LASTS, type Step } from "./film";

const next = (step: Step): Step | null =>
  step === "whole" ? "broken" : step === "broken" ? 0 : step + 1 < fixes.length ? step + 1 : null;

export function Copies() {
  const [{ step, before }, go] = useState<{ step: Step; before: Step | null }>(() =>
    isCalm() ? { step: 0, before: null } : { step: "whole", before: null },
  );
  const [isPlaying, play] = useState(() => !isCalm());
  const show = (step: Step) => go((now) => (now.step === step ? now : { step, before: now.step }));

  // It waits until somebody can see it, and stops where they stop it.
  const film = useRef<HTMLDivElement>(null);
  const [isSeen, see] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => see(!!entry?.isIntersecting), { threshold: 0.5 });
    watch.observe(film.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const after = next(step);
    if (!isPlaying || !isSeen || after === null) return;
    const timer = setTimeout(() => show(after), typeof step === "number" ? LASTS.fix : LASTS[step]);
    return () => clearTimeout(timer);
  }, [step, isPlaying, isSeen]);

  const scale = useRef<HTMLDivElement>(null);
  const paint = useMemo(
    () => filmOf(step, before, (x) => scale.current?.style.setProperty("--pan", `${x.toFixed(1)}px`)),
    [step, before],
  );
  const fix = typeof step === "number" ? fixes[step]! : null;
  return (
    <>
      <div className="film" ref={film}>
        <Canvas
          paint={paint}
          label={fix ? `A copy of the day. ${fix.says}` : "One call from school, and half of the day is red."}
        />
        <div className="scale" aria-hidden="true" ref={scale}>
          {["8 am", "10", "12 pm", "2", "4", "6", "8", "10 pm"].map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>
      <div className="copies">
        <div className="faces" role="group" aria-label="Whose copy to look at">
          {fixes.map(({ key, name }, i) => (
            <button
              key={key}
              type="button"
              aria-label={name}
              aria-pressed={step === i}
              onClick={() => {
                play(false);
                show(i);
              }}
            >
              <Mugshot of={key} />
            </button>
          ))}
        </div>
        <p>
          {fix ? (
            <>
              <b>{fix.name}</b>
              {fix.says}
            </>
          ) : (
            <b>School calls. Leo has a fever.</b>
          )}
        </p>
      </div>
    </>
  );
}
