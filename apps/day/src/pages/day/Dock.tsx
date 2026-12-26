import { nameOf } from "day-rules";
import { useState } from "react";
import type { DayApp, Letter } from "../../live/types";
import { hasNews, YourCalendar } from "./Calendar";
import { AskByFilm } from "./Film";
import { PassOn } from "./PassOn";
import { isStuck, isYours } from "./words";

/** The strip under the town: the one thing to do next. */
export function WhatHappened({ app }: { app: DayApp }) {
  const shocks = app.state?.sample?.shocks ?? [];
  return (
    <section className={`dock ask ${shocks.length ? "" : "own"}`} aria-labelledby="ask">
      <h2 id="ask">What went wrong?</h2>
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
      <Tell tell={app.tell} act="Add change" hint={shocks.length ? "Or type another change" : HINT} />
    </section>
  );
}

const HINT = "My train is late.";

type TellProps = { tell(text: string): void; hint: string; act: string; label?: string };

/** Say in your own words what went wrong, or who could help. */
export function Tell({ tell, hint, act, label = "What goes wrong, in your own words" }: TellProps) {
  const [text, setText] = useState("");
  return (
    <form
      className="tell"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        tell(text.trim());
        setText("");
      }}
    >
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label={label}
        placeholder={hint}
        maxLength={280}
      />
      <button type="submit" className="secondary" disabled={!text.trim()}>
        {act}
      </button>
    </form>
  );
}

export function Broken({ app, solve }: { app: DayApp; solve(): void }) {
  const { sample } = app.state!;
  return (
    <section className="dock" aria-label="What no longer works">
      <div className="acts">
        <button className="go" onClick={solve}>
          {app.plans ? "See plans again" : "Find eight plans"}
        </button>
        {sample && (
          <button className="quiet" onClick={app.restart}>
            Try another change
          </button>
        )}
      </div>
      {!sample && <Tell tell={app.tell} act="Add it" hint="What else changed?" />}
    </section>
  );
}
const STANDS: Record<Letter["state"], string> = { held: "Preparing", sent: "Waiting", yes: "Yes", no: "No" };
/** A mail that got stuck comes back to you. */
const STUCK = {
  unsure: "We don't know if this arrived. Pass it on yourself to be safe.",
  failed: "Your mail did not take this one. Pass it on yourself.",
};

/** How far one message has got, in a word or two. */
function stands(letter: Letter, sample: boolean): string {
  const { asks, state, mail, partly } = letter;
  if (state === "held") return "Preparing";
  if (state === "sent" && mail === "sending") return "Sending";
  if (!sample && isYours(letter)) return asks ? "Yours to send" : "Yours to tell";
  if (partly) return "Not all of it";
  return asks ? STANDS[state] : "Told";
}

/** Everybody who has to hear about the new day, and your calendar with them. */
export function Answers({ app }: { app: DayApp }) {
  const { day, letters, sample, mine, yours } = app.state!;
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
                (isYours(letter) && isStuck(letter.mail) ? STUCK[letter.mail as "unsure"] : letter.text)}
            </p>
            {app.owning && letter.state === "sent" && (!letter.mail || isStuck(letter.mail)) && (
              <PassOn name={nameOf(day, letter.to)} letter={letter} sent={() => app.owning!.passOn(letter)} />
            )}
            {app.owning?.film && letter.asks && letter.state === "sent" && (
              <AskByFilm
                name={nameOf(day, letter.to)}
                letter={letter}
                make={(toy) => app.owning!.film!(letter, toy)}
              />
            )}
          </li>
        ))}
        {yours.map((one) => (
          <li key={one.who + one.thing} className={one.done ? "told" : "sent"}>
            <b>{one.who[0]!.toUpperCase() + one.who.slice(1)}</b>
            <span className="stand">{one.done ? "Told" : "Yours to tell"}</span>
            <p>{one.says}</p>
            {mine && (
              <span className="ways-on">
                <button
                  type="button"
                  className={one.done ? "quiet" : "go small"}
                  onClick={() => app.told(one, !one.done)}
                >
                  {one.done ? "Not yet" : "I told them"}
                </button>
              </span>
            )}
          </li>
        ))}
        {calendar && hasNews(calendar.due) && <YourCalendar calendar={calendar} />}
      </ul>
      {mine && <Tell tell={app.tell} act="Add change" hint="Something else went wrong? Say it here" />}
    </section>
  );
}
