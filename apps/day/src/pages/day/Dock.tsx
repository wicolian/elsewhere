import { nameOf, type Day, type Problem } from "day-rules";
import { useState } from "react";
import type { DayApp, Letter } from "../../live/types";
import { inside } from "./words";

/** The strip under the town: the one thing to do next. */
export function WhatHappened({ app }: { app: DayApp }) {
  const [text, setText] = useState("");
  const shocks = app.state?.sample?.shocks ?? [];
  return (
    <section className="dock ask" aria-labelledby="ask">
      <h2 id="ask">What goes wrong?</h2>
      <ul className="shocks">
        {shocks.map((shock) => (
          <li key={shock.key}>
            <button type="button" onClick={() => app.shock(shock.key)}>
              {shock.says}
            </button>
          </li>
        ))}
      </ul>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) app.tell(text.trim());
        }}
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Something else that goes wrong"
          placeholder="Or type your own: lunch is off, I'm 40 minutes late"
          maxLength={280}
        />
        <button type="submit" className="quiet" disabled={!text.trim()}>
          Break it
        </button>
      </form>
    </section>
  );
}

/** A phone shows two of the problems, so the way out stays on the screen. The town shows them all. */
const SHOWN = { wide: 4, narrow: 2 };

type BrokenProps = { found: Problem[]; solve(): void; undo: (() => void) | null };

export function Broken({ found, solve, undo }: BrokenProps) {
  return (
    <section className="dock broken" aria-label="What no longer works">
      <ul className="problems">
        {found.slice(0, SHOWN.wide).map((problem, i) => (
          <li key={problem.says} className={i < SHOWN.narrow ? "" : "wide"}>
            {problem.says}
          </li>
        ))}
        {(["wide", "narrow"] as const).map(
          (size) =>
            found.length > SHOWN[size] && (
              <li key={size} className={`more ${size}`}>
                And {found.length - SHOWN[size]} more.
              </li>
            ),
        )}
      </ul>
      <div className="acts">
        <button type="button" className="go" onClick={solve}>
          Find me a day that works
        </button>
        {undo && (
          <button type="button" className="quiet" onClick={undo}>
            It didn't happen
          </button>
        )}
      </div>
    </section>
  );
}

const STANDS: Record<Letter["state"], string> = { held: "Not sent", sent: "Waiting", yes: "Yes", no: "No" };

export function Answers({ day, letters, own }: { day: Day; letters: Letter[]; own: boolean }) {
  return (
    <section className="dock answers" aria-label="Messages">
      <ul>
        {letters.map((letter) => (
          <li key={letter.to} className={letter.asks ? letter.state : "told"}>
            <b>{nameOf(day, letter.to)}</b>
            <span className="stand">{letter.asks ? STANDS[letter.state] : own ? "To tell" : "Told"}</span>
            <p>{letter.note ?? letter.text}</p>
            {own && letter.link && letter.state === "sent" && (
              <PassOn
                name={nameOf(day, letter.to)}
                text={letter.text}
                link={letter.asks ? letter.link : null}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** On your own day you send the messages yourself, with whatever you use to talk to that person. */
function PassOn({ name, text, link }: { name: string; text: string; link: string | null }) {
  const [copied, setCopied] = useState(false);
  const all = link ? `${text}\n\n${link}` : text;
  const send = async () => {
    if (navigator.share) return navigator.share({ text: all }).catch(() => undefined); // they closed the sheet
    await navigator.clipboard.writeText(all);
    setCopied(true);
  };
  return (
    <button type="button" className="quiet" onClick={send}>
      {copied ? "Copied. Paste it in a message" : `Send to ${inside(name)}`}
    </button>
  );
}
