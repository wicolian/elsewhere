import { inside, list, nameOf, problems, upper, type Thing } from "day-rules";
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { titlesOf } from "../../../convex/same";
import type { DayApp, DayState, Letter } from "../../live/types";
import { Answers } from "./Dock";
import { AddToCalendar } from "./AddToCalendar";
import { Face } from "./Care";
import { ReadDay } from "./ReadDay";
import { Share } from "./Share";
import { title } from "./captions";
import { partsOf, saySome } from "./parts";
import { helps, Phone, replyOf } from "./Phone";
import { notAgreed, refusal } from "./words";

/** Somebody has answered on a sample day, and is still saying so. */
export type Spoken = {
  letter: Letter;
  yes: boolean;
  /** a no to these, and a yes to the rest */
  refused: string[];
  note: string;
  helps: boolean;
};
type Props = { app: DayApp; spoken: Spoken | null; speak(what: Spoken | null): void };

export function After({ app, spoken, speak }: Props) {
  const { day, letters, mine, sample } = app.state!;
  /** They would rather look at their own day first. Until then the phone of whoever has to say yes is simply there. */
  const [isAway, putAway] = useState(false);
  const [answered, remember] = useState("");
  const [inbox, read] = useState(!sample);
  const waiting =
    sample && mine ? letters.find((l) => l.state === "sent" && l.asks && l.waits !== null) : undefined;
  const wait = spoken?.letter ?? waiting;
  const last = useRef<string>(undefined);
  useEffect(() => {
    if (!waiting) return;
    last.current = waiting.to;
  }, [waiting?.to]);
  useEffect(() => {
    if (last.current && letters.some((l) => l.to === last.current && l.state === "yes"))
      remember(last.current);
  }, [letters]);
  const person = day.people.find((p) => p.key === answered);
  const phone = wait && (!isAway || spoken);
  // The phone is long, and what comes after it begins at the top.
  const isPhone = !!phone;
  useEffect(() => {
    if (!isPhone) window.scrollTo(0, 0);
  }, [isPhone]);
  const isOver =
    !!sample &&
    !!letters.length &&
    !spoken &&
    !letters.some((l) => l.asks && (l.state === "sent" || l.state === "held"));
  const answer = (yes: boolean, cant?: string[]) => {
    const isHelp = helps(day, waiting!.to);
    const note = cant
      ? saySome(day, waiting!.to, partsOf(day, waiting!), cant)
      : replyOf(sample?.key, waiting!.to, yes, isHelp);
    speak({ letter: waiting!, yes, refused: titlesOf(day.things, cant), note, helps: isHelp });
    void app.answerFor(waiting!, yes ? "yes" : "no", note, cant);
  };
  const says = spoken && !spoken.yes ? refusal(nameOf(day, spoken.letter.to), spoken.refused) : null;
  const isBroken = problems(day).length > 0;
  return (
    <main
      className={
        "after" +
        (phone ? " replying" : "") +
        (person || isOver ? " answered" : "") +
        (says && isBroken ? " broken" : "")
      }
    >
      <div className="day-heading" aria-live="polite">
        <h1>
          {says ??
            (isOver
              ? "Your day works again."
              : phone
                ? `${nameOf(day, wait.to)} sees it now.`
                : "This is your day now.")}
        </h1>
        {says ? (
          <p>{isBroken ? "The eight planners start again." : "Your day still works."}</p>
        ) : isOver ? (
          <p>{tally(app)}</p>
        ) : (
          sample && (
            <p>
              {phone
                ? `This is a sample, so you are ${nameOf(day, wait.to)}.`
                : "Only their yes makes it real."}
            </p>
          )
        )}
      </div>
      <ReadDay
        day={day}
        view={phone ? "phone" : "kept"}
        visitor={isOver ? undefined : person?.ink}
        open={notAgreed(app.state!)}
      />
      {!phone && !isOver && <NotToday state={app.state!} />}
      {phone ? (
        <Phone
          key={wait.to}
          app={app}
          letter={wait}
          spoken={spoken}
          answer={answer}
          heard={() => speak(null)}
          close={() => putAway(true)}
        />
      ) : (
        <div className="inbox">
          {isOver ? (
            <div className="acts">
              <Link className="go" href="/new">
                Fix your own day
              </Link>
              <Share />
              <button className="quiet" onClick={app.restart}>
                Break this one again
              </button>
            </div>
          ) : (
            person && (
              <div className="accepted" role="status">
                <Face ink={person.ink} />
                {person.name} says yes
              </div>
            )
          )}
          {wait && (
            <button className="go" onClick={() => putAway(false)}>
              Be {nameOf(day, wait.to)}
            </button>
          )}
          {sample && (
            <button className="quiet" onClick={() => read(!inbox)} aria-expanded={inbox}>
              {inbox ? "Hide who saw it" : "See who saw it"}
            </button>
          )}
          {inbox && <Answers app={app} />}
          {!sample && mine && !app.owning?.calendar && (
            <div className="acts to-calendar">
              <AddToCalendar state={app.state!} />
            </div>
          )}
        </div>
      )}
    </main>
  );
}

/** How the sample day ended: what still happens, what waits, and who agreed. */
/** What left the street has not left the plan: when it moved to another day, and who still has to agree to that. */
function NotToday({ state }: { state: DayState }) {
  const open = notAgreed(state);
  const gone = state.day.things.filter((t) => t.state !== "on" && !t.light).sort((a, b) => a.start - b.start);
  if (!gone.length) return null;
  return (
    <ul className="not-today">
      {gone.map((t) => (
        <li key={t.key}>
          <b>{title(t)}</b>{" "}
          {[t.state === "off" ? "not today" : "another day", open.get(t.key)].filter(Boolean).join(", ")}
        </li>
      ))}
    </ul>
  );
}

function tally(app: DayApp): string {
  const { day, letters } = app.state!;
  const those = (state: Thing["state"]) =>
    day.things
      .filter((t) => !t.light && t.state === state)
      .sort((a, b) => a.start - b.start)
      .map(title);
  const on = those("on"),
    later = those("later");
  const no = new Set(letters.filter(({ state }) => state === "no").map(({ to }) => to));
  const yes = new Set(
    letters.filter((l) => l.asks && l.state === "yes" && !no.has(l.to)).map(({ to }) => to),
  );
  const people = day.people
    .filter(({ key }) => yes.has(key))
    // Your own people first, and then the dentist.
    .sort((a, b) => +(a.role === "desk") - +(b.role === "desk"))
    .map(({ name }) => inside(name));
  const says = (names: string[], one: string, more: string) =>
    names.length ? [`${upper(list(names))} ${names.length === 1 ? one : more}.`] : [];
  return [
    ...says(on, "still happens", "still happen"),
    ...says(later, "waits for another day", "wait for another day"),
    ...says(people, "said yes", "said yes"),
  ].join(" ");
}
