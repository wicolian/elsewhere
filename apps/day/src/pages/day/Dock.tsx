import { list, nameOf } from "day-rules";
import { useState } from "react";
import type { DayApp, Letter } from "../../live/types";
import { understand } from "../../live/understand";
import { Mic } from "../../ui/Mic";
import { Notice } from "../../ui/Notice";
import { YourCalendar } from "./Calendar";
import { askFirst } from "./captions";
import { AskByFilm } from "./Film";
import { PassOn } from "./PassOn";
import { ShownTo } from "./Shown";
import { inOrder, isStuck, isYours, once } from "./words";

/** The strip under the town: the one thing to do next. */
export function WhatHappened({ app, title = "What went wrong?" }: { app: DayApp; title?: string }) {
  const shocks = app.state?.sample?.shocks ?? [];
  return (
    <section className={`dock ask ${shocks.length ? "" : "own"}`} aria-labelledby="ask">
      <h2 id="ask">{title}</h2>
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
      <Tell app={app} act="Add change" hint={shocks.length ? "Or type another change" : HINT} />
    </section>
  );
}

const HINT = "My train is late.";

/** A day with one or two things in it, and nothing wrong. Before anything can go wrong with it, it needs the rest. */
export function WhatElse({ app }: { app: DayApp }) {
  // What went wrong is read as news. "Dinner with Sam at 7" is none.
  const isNews = (text: string) => understand(text, app.state!.day).troubles.length > 0;
  return (
    <section className="dock ask own" aria-labelledby="ask">
      <h2 id="ask">What else is on that day?</h2>
      <Tell
        app={app}
        tell={(text) => void (isNews(text) ? app.tell(text) : app.add(text))}
        act="Add it"
        look="go"
        label="What else is on that day, or what went wrong"
        hint="Dinner with Sam at 7"
      />
      <p>Something went wrong? Say that here too.</p>
    </section>
  );
}

type TellProps = {
  app: DayApp;
  tell?(text: string): void;
  hint: string;
  act: string;
  label?: string;
  look?: "secondary" | "go";
};

/** Say in your own words what went wrong, or who could help. */
export function Tell({
  app,
  tell = app.tell,
  hint,
  act,
  label = "What goes wrong, in your own words",
  look = "secondary",
}: TellProps) {
  const [text, setText] = useState("");
  const [problem, warn] = useState<string | null>(null);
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
      {app.hears && <Mic heard={setText} tell={warn} />}
      <button type="submit" className={look} disabled={!text.trim()}>
        {act}
      </button>
      <Notice says={problem} close={() => warn(null)} />
    </form>
  );
}

export function Broken({ app, solve }: { app: DayApp; solve(): void }) {
  const { sample } = app.state!;
  return (
    <section className="dock" aria-label="What no longer works">
      <div className="acts">
        <button className="go" onClick={solve}>
          {/* On a day of your own there may be fewer than eight good ways. Then nobody promises eight. */}
          {app.plans ? "See plans again" : sample ? "Find eight plans" : "Ask eight planners"}
        </button>
        {sample && (
          <button className="quiet" onClick={app.restart}>
            Try another change
          </button>
        )}
      </div>
      {!sample && <Tell app={app} act="Add it" hint="What else changed?" />}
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
  const { asks, state, mail, refused } = letter;
  if (state === "held") return "Preparing";
  if (state === "sent" && mail === "sending") return "Sending";
  if (!sample && isYours(letter)) return asks ? "Yours to show" : "Yours to tell";
  if (refused.length) return `No: ${list(refused)}`;
  return asks ? STANDS[state] : "Told";
}

/** Everybody who has to hear about the new day, and your calendar with them. */
export function Answers({ app }: { app: DayApp }) {
  const { day, letters, sample, mine, yours } = app.state!;
  const calendar = app.owning?.calendar;
  const tells = yours
    .map((one) => ({ ...one, ask: askFirst(day, one.says) }))
    .map((one) => ({ ...one, once: one.done ? null : once(day, letters, { to: null, about: [one.thing] }) }))
    .sort((a, b) => Number(!!a.once) - Number(!!b.once));
  return (
    <section className="dock answers" aria-label="Who sees it">
      <ul>
        {inOrder(day, letters).map((letter) => {
          // Nobody tells the plumber that Vik is home before Vik has said so.
          const later = letter.passed ? null : once(day, letters, letter);
          return (
            <ShownTo
              key={letter.id ?? letter.to}
              {...{ day, to: letter.to, shows: letter.shows }}
              stand={later ?? stands(letter, sample !== null)}
              look={later ? "later" : letter.asks ? letter.state : "told"}
              words={<p className="said">{letter.text}</p>}
            >
              {letter.note ? (
                <p className="note">“{letter.note}”</p>
              ) : (
                isYours(letter) &&
                isStuck(letter.mail) && <p className="note">{STUCK[letter.mail as "unsure"]}</p>
              )}
              {!later && app.owning && letter.state === "sent" && (!letter.mail || isStuck(letter.mail)) && (
                <PassOn
                  name={nameOf(day, letter.to)}
                  letter={letter}
                  sent={() => app.owning!.passOn(letter)}
                  said={(yes) => void app.answerFor(letter, yes ? "yes" : "no")}
                />
              )}
              {!later && app.owning?.film && letter.asks && letter.state === "sent" && (
                <AskByFilm
                  name={nameOf(day, letter.to)}
                  letter={letter}
                  make={(toy) => app.owning!.film!(letter, toy)}
                />
              )}
            </ShownTo>
          );
        })}
        {tells.map((one) => (
          <li key={one.who + one.thing} className={one.done ? "told" : one.once ? "later" : "sent"}>
            <b>{one.who[0]!.toUpperCase() + one.who.slice(1)}</b>
            <span className="stand">
              {one.done
                ? one.ask
                  ? "Said yes"
                  : "Told"
                : (one.once ?? (one.ask ? "Yours to ask" : "Yours to tell"))}
            </span>
            <p>{one.ask ?? one.says}</p>
            {mine && !one.once && (
              <span className="ways-on">
                <button
                  type="button"
                  className={one.done ? "quiet" : "go small"}
                  onClick={() => app.told(one, !one.done)}
                >
                  {one.done ? "Not yet" : one.ask ? "They said yes" : "I told them"}
                </button>
              </span>
            )}
          </li>
        ))}
        {calendar && <YourCalendar calendar={calendar} />}
      </ul>
      {mine && <Tell app={app} act="Add change" hint="What else went wrong?" />}
    </section>
  );
}
