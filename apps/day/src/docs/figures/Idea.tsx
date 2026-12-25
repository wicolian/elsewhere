import { applyShock, letters, problems, SAMPLES, TEMPERS, type Day } from "day-rules";
import { useEffect, useState } from "react";
import { Strip } from "../../land";

const sample = SAMPLES[0]!;
const before = sample.day;
const broken = applyShock(before, sample.shocks[0]!);
const trouble = new Set(problems(broken).flatMap(({ things }) => things));
const steps = ["The day", "The call", "Eight plans", "Keep one"];

/** The same rule-based repairs as the home film, without blocking the article. */
export function Idea() {
  const [step, show] = useState(0);
  const [days, receive] = useState<Day[]>([]);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const planner = new Worker(new URL("../../pages/home/sample.worker.ts", import.meta.url), {
      type: "module",
    });
    planner.onmessage = ({ data }: MessageEvent<{ days: Day[] }>) => {
      receive(data.days);
      planner.terminate();
    };
    planner.onerror = () => fail(true);
    return () => planner.terminate();
  }, []);
  const kept = days[TEMPERS.findIndex((one) => one.key === "keep")];
  const text = [
    "Each building is an event. Follow the hours from left to right.",
    `Leo has a fever. ${trouble.size} events no longer work.`,
    "Each planner repairs a whole copy. Colour marks its changes.",
    kept ? `One plan becomes real. ${letters(broken, kept).length} messages are ready.` : "",
  ];
  return (
    <figure className="idea">
      <div role="group" aria-label="Steps of a repair">
        {steps.map((name, i) => (
          <button type="button" key={name} aria-pressed={step === i} onClick={() => show(i)}>
            {name}
          </button>
        ))}
      </div>
      {step >= 2 && !kept ? (
        <p role="status">
          {failed ? "Couldn’t load the example. Reload to try again." : "Making eight copies"}
        </p>
      ) : (
        <>
          {step === 2 ? (
            <ol className="guide-copies">
              {days.map((day, i) => (
                <li key={TEMPERS[i]!.key}>
                  <b>{TEMPERS[i]!.name}</b>
                  <Strip day={day} real={broken} />
                </li>
              ))}
            </ol>
          ) : (
            <Strip day={step === 0 ? before : step === 1 ? broken : kept!} className="idea-strip" />
          )}
          <figcaption aria-live="polite">{text[step]}</figcaption>
        </>
      )}
    </figure>
  );
}
