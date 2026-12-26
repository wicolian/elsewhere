import { asksWhen, byBus, type Problem } from "day-rules";
import { redIn, Strip } from "../../land";
import { Link } from "wouter";
import type { DayApp, OwnPhone } from "../../live/types";
import { FEW } from "../../live/understand";
import { count, notAgreed } from "./words";
import { Choose, Questions, Steer } from "./Asked";
import { ReadDay } from "./ReadDay";
import { TextThis } from "./TextIt";
import { WhatElse, WhatHappened, Broken, Tell } from "./Dock";
import { AddToCalendar } from "./AddToCalendar";
import { CameAlong, IntoCalendar } from "./Calendar";

type Props = {
  app: DayApp;
  found: Problem[];
  wants: boolean;
  solve(): void;
  asking: boolean;
  /** null when it can't be texted, or not now */
  phone: OwnPhone | null;
  /** once that is done */
  onward(done: unknown): void;
};
export function Original({ app, found, wants, solve, asking, phone, onward }: Props) {
  const { day, sample, reading, unsure, questions, choice, mine } = app.state!;
  // While something is not clear, nobody may say that the day works.
  const isClear = !reading && !unsure.length && !questions.length;
  // One question at a time, with its own place to answer it.
  const when = mine && !reading ? unsure.find(asksWhen) : undefined;
  // Whether it can move comes first. "It can't move, so miss it" below that would answer for them.
  const mayMove = questions.some(({ about }) =>
    day.things.some(({ key, title }) => title === about && choice?.things.includes(key)),
  );
  const trouble = new Set(found.flatMap((p) => p.things));
  const red = redIn(day);
  const text = red === 1 ? "One thing" : count(red) + " things";
  const works = red === 1 ? "works" : "work";
  const broken = !!found.length;
  const buses = byBus(day).length;
  const isSmall = !sample && day.things.length <= FEW;
  if (!day.things.length && !reading)
    return (
      <main className="empty-day">
        <h1>
          {app.owning?.calendar?.brought
            ? "Your calendar is empty."
            : day.troubles?.length
              ? "What else is on that day?"
              : "No times found."}
        </h1>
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
            : !isClear && !reading
              ? questions.length || when
                ? "Quick question"
                : "This is what I have so far."
              : day.wrong
                ? isClear
                  ? wants
                    ? "Your day still works, but not as you asked."
                    : "Your day works all the same"
                  : day.wrong
                : (sample?.name ?? "Your day")}
        </h1>
        {broken && (
          <p>
            {!red ||
            (app.state!.letters.some((l) => l.state === "no") &&
              day.things.some((t) => t.light && trouble.has(t.key)))
              ? "Care needs a new plan."
              : text +
                " " +
                (day.wrong ? "no longer " + works : red === 1 ? "does not work yet" : "do not work yet") +
                "."}
          </p>
        )}
        {!broken && isClear && sample && <p>{sample.says}</p>}
        {!broken && isClear && !!buses && <p>There is time to take the bus.</p>}
      </div>
      <ReadDay day={day} view="day" found={found} open={notAgreed(app.state!)} />
      {unsure.map((one) =>
        one === when ? (
          <section key={one} className="dock when-is">
            <h2>{one}</h2>
            <Tell app={app} tell={(text) => app.tell(text, one)} act="Answer" label={one} hint="10:30 to 2" />
          </section>
        ) : (
          <p key={one}>{one}</p>
        ),
      )}
      <Questions app={app} />
      <Steer app={app} />
      {app.owning?.calendar?.brought && <CameAlong brought={app.owning.calendar.brought} />}
      {reading || asking ? (
        <p role="status">{reading ? "Reading your day" : "Opening eight copies"}</p>
      ) : !mine ? (
        <p>
          You can follow this day. <Link href="/new">Try your own</Link>
        </p>
      ) : choice ? (
        !mayMove && <Choose app={app} onward={onward} />
      ) : broken || wants ? (
        <>
          <Broken app={app} solve={solve} />
          {phone && <TextThis phone={phone} />}
        </>
      ) : (
        <>
          {!when && (isSmall ? <WhatElse app={app} /> : <WhatHappened app={app} />)}
          {phone && <TextThis phone={phone} />}
          {!sample && isClear && !app.owning?.calendar && (
            <div className="acts to-calendar">
              <AddToCalendar state={app.state!} look={isSmall ? "quiet" : "secondary"} />
            </div>
          )}
          {isClear && app.owning?.calendar && <IntoCalendar calendar={app.owning.calendar} />}
        </>
      )}
    </main>
  );
}
