import { type Problem } from "day-rules";
import { Strip } from "../../land";
import { Link } from "wouter";
import type { DayApp } from "../../live/types";
import { count } from "./words";
import { ReadDay } from "./ReadDay";
import { WhatHappened, Broken } from "./Dock";
import { CameAlong } from "./Calendar";

type Props = { app: DayApp; found: Problem[]; solve(): void; asking: boolean };
export function Original({ app, found, solve, asking }: Props) {
  const { day, sample, reading, unsure, mine } = app.state!;
  const trouble = new Set(found.flatMap((p) => p.things));
  const text = trouble.size === 1 ? "One thing" : count(trouble.size) + " things";
  const works = trouble.size === 1 ? "works" : "work";
  const broken = !!found.length;
  if (!day.things.length && !reading)
    return (
      <main className="empty-day">
        <h1>{app.owning?.calendar?.brought ? "Your calendar is empty." : "No times found."}</h1>
        <Strip day={day} className="empty-strip" />
        <p>Try “Dentist at 10, lunch at 1”.</p>
        {unsure.map((one) => (
          <p key={one}>{one}</p>
        ))}
        {mine && (
          <button className="go" onClick={app.owning?.rephrase ?? app.restart}>
            Describe the day
          </button>
        )}
      </main>
    );
  return (
    <main className={"original" + (broken ? " broken" : "")}>
      <div className="day-heading" aria-live="polite">
        <h1>
          {broken
            ? (day.wrong ?? "Some plans overlap.")
            : day.wrong
              ? "Your day works all the same"
              : (sample?.name ?? "Your day")}
        </h1>
        {broken && (
          <p>
            {app.state!.letters.some((l) => l.state === "no") &&
            day.things.some((t) => t.light && trouble.has(t.key))
              ? "Care needs a new plan."
              : text +
                " " +
                (day.wrong
                  ? "no longer " + works
                  : trouble.size === 1
                    ? "does not work yet"
                    : "do not work yet") +
                "."}
          </p>
        )}
        {!broken && sample && <p>{sample.says}</p>}
      </div>
      <ReadDay day={day} view="day" found={found} />
      {unsure.map((one) => (
        <p key={one}>{one}</p>
      ))}
      {app.owning?.calendar?.brought && <CameAlong brought={app.owning.calendar.brought} />}
      {reading || asking ? (
        <p role="status">{reading ? "Reading your day" : "Opening eight copies"}</p>
      ) : !mine ? (
        <p>
          You can follow this day. <Link href="/new">Try your own</Link>
        </p>
      ) : broken ? (
        <Broken app={app} solve={solve} />
      ) : (
        <WhatHappened app={app} />
      )}
    </main>
  );
}
