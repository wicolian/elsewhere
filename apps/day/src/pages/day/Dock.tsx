import { nameOf, type Problem } from "day-rules";
import { useState } from "react";
import type { DayApp, Letter } from "../../live/types";
import { hasNews, YourCalendar } from "./Calendar";
import { PassOn } from "./PassOn";

/** The strip under the town: the one thing to do next. */
export function WhatHappened({ app }: { app: DayApp }) {
  const shocks = app.state?.sample?.shocks ?? [];
  return (
    <section className={`dock ask ${shocks.length ? "" : "own"}`} aria-labelledby="ask">
      <h2 id="ask">What goes wrong?</h2>
      {shocks.length > 0 && (
        <ul className="shocks">
          {shocks.map((shock) => (
            <li key={shock.key}>
              <button type="button" onClick={() => app.shock(shock.key)}>
                {shock.says}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Tell app={app} hint={shocks.length ? "Or type your own: lunch is off, I'm 40 minutes late" : HINT} />
    </section>
  );
}

const HINT = "Leo is ill. Lunch is off. My train is 40 minutes late.";

/** Say in your own words what went wrong. */
function Tell({ app, hint }: { app: DayApp; hint: string }) {
  const [text, setText] = useState("");
  return (
    <form
      className="tell"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        app.tell(text.trim());
        setText("");
      }}
    >
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label="What goes wrong, in your own words"
        placeholder={hint}
        maxLength={280}
      />
      <button type="submit" className="quiet" disabled={!text.trim()}>
        Break it
      </button>
    </form>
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

const STANDS: Record<Letter["state"], string> = { held: "Sending", sent: "Waiting", yes: "Yes", no: "No" };
/** A mail that got stuck comes back to you. */
const STUCK = {
  unsure: "We don't know if this arrived. Pass it on yourself to be safe.",
  failed: "Your mail did not take this one. Pass it on yourself.",
};
const isStuck = (mail: Letter["mail"]) => mail === "unsure" || mail === "failed";

function stands({ asks, state, mail }: Letter, sample: boolean): string {
  if (state === "sent" && mail === "sending") return "Sending";
  if (state === "sent" && isStuck(mail)) return "Yours to send";
  if (asks) return STANDS[state];
  return sample || mail === "sent" ? "Told" : "To tell";
}

/** Everybody who has to hear about the new day, and your calendar with them. */
export function Answers({ app }: { app: DayApp }) {
  const { day, letters, sample, mine } = app.state!;
  const calendar = app.owning?.calendar;
  return (
    <section className="dock answers" aria-label="Messages">
      <ul>
        {letters.map((letter) => (
          <li key={letter.to} className={letter.asks ? letter.state : "told"}>
            <b>{nameOf(day, letter.to)}</b>
            <span className="stand">{stands(letter, sample !== null)}</span>
            <p>
              {letter.note ??
                (letter.state === "sent" && isStuck(letter.mail)
                  ? STUCK[letter.mail as "unsure"]
                  : letter.text)}
            </p>
            {!sample && mine && letter.state === "sent" && (!letter.mail || isStuck(letter.mail)) && (
              <PassOn name={nameOf(day, letter.to)} letter={letter} />
            )}
          </li>
        ))}
        {calendar && hasNews(calendar.due) && <YourCalendar calendar={calendar} />}
      </ul>
      {mine && <Tell app={app} hint="Something else went wrong? Say it here" />}
    </section>
  );
}
