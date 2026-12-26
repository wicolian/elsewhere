import { nameOf, type Day } from "day-rules";
import { useEffect, useState } from "react";
import type { DayApp, Letter } from "../../live/types";
import { Code } from "../../ui/Code";
import type { Spoken } from "./After";
import { Face } from "./Care";
import { fetchLine, lineOf, Talk, wordsOf } from "./Talk";

type Props = {
  app: DayApp;
  letter: Letter;
  spoken: Spoken | null;
  answer(yes: boolean): void;
  heard(): void;
  close(): void;
};
export function Phone({ app, letter, spoken, answer, heard, close }: Props) {
  const { day, letters, sample } = app.state!;
  const person = day.people.find((p) => p.key === letter.to)!;
  const others = letters.filter((l) => l.to !== letter.to && l.asks && l.state === "sent");
  const [yes, no] = [true, false].map((way) =>
    lineOf(sample?.key, letter.to, way, spoken?.helps ?? helps(day, letter.to)),
  );
  useEffect(() => {
    for (const line of [yes, no]) if (line) fetchLine(line).catch(() => {});
  }, [yes, no]);
  const left = useCountdown(spoken ? null : letter.waits);
  const line = spoken && (spoken.yes ? yes : no);
  const isFirst = !letters.some((l) => l.state === "no");
  return (
    <section className="phones" aria-label="Sample reply">
      {!spoken && (
        <div className="waiting">
          {others.slice(0, 3).map((l) => (
            <span key={l.to}>{nameOf(day, l.to)}</span>
          ))}
        </div>
      )}
      <div className="device">
        <div className="glass">
          <i className="speaker" />
          {spoken ? (
            <>
              {line ? (
                <Talk line={line} done={heard} />
              ) : (
                <Said ink={person.ink} words={spoken.note} done={heard} />
              )}
              <div className="decide">
                <button className="quiet" onClick={heard}>
                  Go on
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="identity">
                <Face ink={person.ink} />
                <h2>Reply as {person.name}</h2>
              </div>
              <p className="bubble">{letter.text}</p>
              <div className="decide">
                <button className="go" onClick={() => answer(true)}>
                  Yes, of course
                </button>
                <button className="secondary" onClick={() => answer(false)}>
                  Sorry, I can’t
                </button>
                {left !== null && (
                  <small aria-hidden="true">
                    {`Or wait: ${person.name} says ${isFirst ? "no" : "yes"} in ${left} seconds`}
                  </small>
                )}
              </div>
            </>
          )}
          <i className="handle" />
        </div>
      </div>
      {letter.link && !spoken && (
        <a className="handoff" href={letter.link} target="_blank" rel="noreferrer">
          <Code says={letter.link} label={"Answer on " + person.name + "’s phone"} />
          Or answer on your own phone
        </a>
      )}
      {!spoken && (
        <button className="quiet see-day" onClick={close}>
          See your day
        </button>
      )}
    </section>
  );
}

/** They have something to do in this day, and not only to agree. */
export const helps = (day: Day, who: string) => day.things.some((t) => t.state === "on" && t.doer === who);

/** What somebody without a film writes back. */
function Said({ ink, words, done }: { ink: number; words: string; done(): void }) {
  useEffect(() => {
    const wait = setTimeout(done, 2600);
    return () => clearTimeout(wait);
  });
  return (
    <figure className="talk still">
      <div>
        <Face ink={ink} />
      </div>
      <figcaption>{words}</figcaption>
    </figure>
  );
}

/** What they say goes into the day too, so the messages show the same words as the film. */
export const replyOf = (sample: string | undefined, to: string, yes: boolean, isHelp: boolean) => {
  const line = lineOf(sample, to, yes, isHelp);
  return line ? wordsOf(line) : yes ? "Yes, of course." : "Sorry, I can’t.";
};

/** Seconds left, and null when there is no hurry. */
function useCountdown(until: number | null): number | null {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (until === null) return;
    const every = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(every);
  }, [until]);
  const left = until === null ? 0 : Math.round((until - now) / 1000);
  return left > 0 && left <= 45 ? left : null;
}
