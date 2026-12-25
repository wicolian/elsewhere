import { nameOf } from "day-rules";
import { useState } from "react";
import type { DayApp, Letter } from "../../live/types";
import { Code } from "../../ui/Code";
import { Face } from "./Care";

export function Phone({ app, letter, close }: { app: DayApp; letter: Letter; close(): void }) {
  const { day, letters } = app.state!;
  const person = day.people.find((p) => p.key === letter.to)!;
  const others = letters.filter((l) => l !== letter && l.asks);
  const [pending, send] = useState(false);
  const answer = (yes: boolean) => {
    send(true);
    void app
      .answerFor(letter, yes ? "yes" : "no", yes ? "Yes, of course." : "Sorry, I can’t.")
      .finally(() => send(false));
  };
  return (
    <section className="phones" aria-label="Sample reply">
      <div className="waiting">
        {others.slice(0, 3).map((l) => (
          <span key={l.to}>{nameOf(day, l.to)}</span>
        ))}
      </div>
      <div className="device">
        <div className="glass">
          <i className="speaker" />
          <div className="identity">
            <Face ink={person.ink} />
            <h2>Reply as {person.name}</h2>
          </div>
          <p className="bubble">{letter.text}</p>
          <div className="decide">
            <button className="go" disabled={pending} onClick={() => answer(true)}>
              Yes, of course
            </button>
            <button className="quiet" disabled={pending} onClick={() => answer(false)}>
              Sorry, I can’t
            </button>
          </div>
          <i className="handle" />
        </div>
      </div>
      {letter.link && (
        <a className="handoff" href={letter.link} target="_blank" rel="noreferrer">
          <Code says={letter.link} label={"Answer on " + person.name + "’s phone"} />
          Or hand it to somebody
        </a>
      )}
      <button className="quiet see-day" onClick={close}>
        See your day
      </button>
    </section>
  );
}
