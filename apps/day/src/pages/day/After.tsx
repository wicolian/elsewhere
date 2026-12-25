import { nameOf } from "day-rules";
import { useEffect, useRef, useState } from "react";
import type { DayApp } from "../../live/types";
import { Answers } from "./Dock";
import { Face } from "./Care";
import { Landscape } from "./Landscape";
import { Phone } from "./Phone";

export function After({ app }: { app: DayApp }) {
  const { day, letters, mine, sample } = app.state!;
  const [open, show] = useState(false);
  const [skip, skipped] = useState(false);
  const [answered, remember] = useState("");
  const [inbox, read] = useState(!sample);
  const wait =
    sample && mine ? letters.find((l) => l.state === "sent" && l.asks && l.waits !== null) : undefined;
  const last = useRef<string>(undefined);
  useEffect(() => {
    if (!wait) return;
    last.current = wait.to;
    if (skip || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setTimeout(() => show(true), 3750);
    return () => clearTimeout(id);
  }, [wait?.to, skip]);
  useEffect(() => {
    if (last.current && letters.some((l) => l.to === last.current && l.state === "yes"))
      remember(last.current);
  }, [letters]);
  const person = day.people.find((p) => p.key === answered);
  const phone = wait && open;
  return (
    <main className={"after" + (phone ? " replying" : "") + (person ? " answered" : "")}>
      <div className="day-heading">
        <h1>This is your day now.</h1>
        {sample && <p>The app plays the people.</p>}
      </div>
      <Landscape day={day} id="real" view={phone ? "phone" : "kept"} visitor={person?.ink} />
      {phone ? (
        <Phone
          app={app}
          letter={wait}
          close={() => {
            show(false);
            skipped(true);
          }}
        />
      ) : (
        <div className="inbox">
          {person && (
            <div className="accepted" role="status">
              <Face ink={person.ink} />
              {person.name} says yes
            </div>
          )}
          {wait && (
            <button className="go" onClick={() => show(true)}>
              Reply as {nameOf(day, wait.to)}
            </button>
          )}
          {sample && (
            <button className="quiet" onClick={() => read(!inbox)} aria-expanded={inbox}>
              {inbox ? "Hide messages" : "See messages"}
            </button>
          )}
          {inbox && <Answers app={app} />}
        </div>
      )}
    </main>
  );
}
