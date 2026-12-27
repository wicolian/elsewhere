import { clock, list, nameOf, type Day, type Thing } from "day-rules";
import { useEffect, useRef, useState } from "react";
import type { DayApp, Letter } from "../../live/types";
import { Code } from "../../ui/Code";
import type { Spoken } from "./After";
import { Face } from "./Care";
import { Changes, TheirStrip, Who, whyIn } from "./TheirDay";
import { inkOf } from "./Shown";
import { locationLabel } from "./Landscape";
import { partsOf, titleFor } from "./parts";
import { fetchLine, lineOf, Talk, wordsOf } from "./Talk";

type Props = {
  app: DayApp;
  letter: Letter;
  spoken: Spoken | null;
  /** `cant`: what the no is about, when the rest is a yes */
  answer(yes: boolean, cant?: string[]): void;
  heard(): void;
  close(): void;
};
export function Phone({ app, letter, spoken, answer, heard, close }: Props) {
  const { day, letters, sample } = app.state!;
  const person = day.people.find((p) => p.key === letter.to)!;
  const parts = partsOf(day, letter);
  /** What they can't do, while you go through it thing by thing. */
  const [cant, pick] = useState<string[] | null>(null);
  const [isRead, read] = useState(false);
  const why = whyIn(letter.text);
  const others = letters.filter((l) => l.to !== letter.to && l.asks && l.state === "sent");
  const [yes, no] = [true, false].map((way) =>
    lineOf(sample?.key, letter.to, way, spoken?.helps ?? helps(day, letter.to)),
  );
  useEffect(() => {
    for (const line of [yes, no]) if (line) fetchLine(line).catch(() => {});
  }, [yes, no]);
  // Their film begins with this very picture.
  const still = yes && `/talk/${yes}.webp`;
  const left = useCountdown(spoken ? null : letter.waits);
  // Whoever touches anything here is reading, and nobody answers over their head.
  const isReading = useRef(false);
  const reads = (event: { target: EventTarget }) => {
    if (spoken || isReading.current || (event.target as Element).closest?.(".decide")) return;
    isReading.current = true;
    app.holdOn(letter);
  };
  // Every no in the recordings is a no to the whole day, so a no to one thing is only written.
  const line = spoken && !spoken.refused.length && (spoken.yes ? yes : no);
  const isFirst = !letters.some((l) => l.state === "no");
  return (
    <section
      className="phones"
      aria-label="Sample reply"
      onPointerDown={reads}
      onWheel={reads}
      onTouchMove={reads}
      onKeyDown={reads}
    >
      {!spoken && (
        <div className="waiting">
          {others.slice(0, 3).map((l) => (
            <span key={l.to}>{nameOf(day, l.to)}</span>
          ))}
        </div>
      )}
      <div className="device">
        <div className={"glass" + (isRead && !cant && !spoken ? " reads" : "")}>
          <i className="speaker" />
          {spoken ? (
            <>
              <h2 className={"verdict " + (spoken.yes ? "yes" : "no")} role="status">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d={spoken.yes ? "M4 10.5 8.2 15 16 5.5" : "M5 5l10 10M15 5 5 15"} />
                </svg>
                {person.name} says{" "}
                {spoken.yes ? "yes" : spoken.refused.length ? `no to this: ${list(spoken.refused)}` : "no"}
              </h2>
              {line ? (
                <Talk line={line} done={heard} lingers={LINGERS_MS} />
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
                {still ? (
                  <img className="filmed" src={still} alt="" width="96" height="96" />
                ) : (
                  <Who name={person.name} ink={inkOf(day, letter.to)} />
                )}
                <h2>{person.name}’s day</h2>
              </div>
              {why && <p className="because">“{why}”</p>}
              <TheirStrip shows={letter.shows} ink={inkOf(day, letter.to)} big cant={cant ?? []} />
              {cant ? (
                <EachPart day={day} to={letter.to} parts={parts} cant={cant} pick={pick} answer={answer} />
              ) : (
                <>
                  <Changes shows={letter.shows} />
                  {isRead && <p className="bubble">{letter.text}</p>}
                  <div className="decide">
                    {left !== null && (
                      <small aria-hidden="true">
                        {`If you wait, ${person.name} says ${isFirst ? "no" : "yes"} in ${left} seconds`}
                      </small>
                    )}
                    <button className="go" onClick={() => answer(true)}>
                      {parts.length > 1 ? "Yes to all" : "Yes, that works"}
                    </button>
                    <button className="secondary" onClick={() => answer(false)}>
                      Sorry, I can’t
                    </button>
                    <div className="less">
                      {parts.length > 1 && (
                        <button
                          className="quiet"
                          onClick={() => {
                            app.holdOn(letter);
                            pick([]);
                          }}
                        >
                          Only some of it
                        </button>
                      )}
                      <button
                        className="quiet"
                        aria-expanded={isRead}
                        onClick={() => {
                          app.holdOn(letter);
                          read(!isRead);
                        }}
                      >
                        {isRead ? "Hide the message" : "Read the message"}
                      </button>
                    </div>
                  </div>
                </>
              )}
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

/** Long enough to tap "Play again", and too short to wait for. */
const LINGERS_MS = 2800;

type EachProps = {
  day: Day;
  to: string;
  parts: Thing[];
  cant: string[];
  pick(cant: string[] | null): void;
  answer: Props["answer"];
};
/** A yes or a no for each thing. All begin as a yes, so you only tap what does not work. */
function EachPart({ day, to, parts, cant, pick, answer }: EachProps) {
  const no = parts.filter(({ key }) => cant.includes(key)).map(({ key }) => key);
  return (
    <>
      <ul className="each">
        {parts.map((thing) => {
          const isNo = no.includes(thing.key);
          const title = titleFor(day, to, thing);
          return (
            <li key={thing.key} role="group" aria-label={title}>
              <span>
                <b>{title}</b>
                <small>
                  {clock(thing.start)} to {clock(thing.end)}
                  {thing.where !== thing.title && ` ${locationLabel(thing.where)}`}
                </small>
              </span>
              <button aria-pressed={!isNo} onClick={() => pick(no.filter((key) => key !== thing.key))}>
                Yes
              </button>
              <button aria-pressed={isNo} onClick={() => pick([...new Set([...no, thing.key])])}>
                No
              </button>
            </li>
          );
        })}
      </ul>
      <div className="decide">
        <button
          className="go"
          onClick={() =>
            no.length && no.length < parts.length ? answer(false, no) : answer(no.length === 0)
          }
        >
          Send
        </button>
        <button className="quiet" onClick={() => pick(null)}>
          Go back
        </button>
      </div>
    </>
  );
}

/** They have something to do in this day, and not only to agree. */
export const helps = (day: Day, who: string) => day.things.some((t) => t.state === "on" && t.doer === who);

/** What somebody without a film writes back. */
function Said({ ink, words, done }: { ink: number; words: string; done(): void }) {
  const end = useRef(done);
  useEffect(() => void (end.current = done));
  useEffect(() => {
    const wait = setTimeout(() => end.current(), Math.max(2600, words.length * 65));
    return () => clearTimeout(wait);
  }, [words]);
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
