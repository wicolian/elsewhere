import { SAMPLES, problems, type Problem } from "day-rules";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { InCopy } from "../live/day";
import type { DayApp } from "../live/types";
import { viewOf } from "../town/view";
import { Header } from "../ui/Header";
import { Pins, thingPins } from "../ui/Pins";
import { TownPrint } from "../ui/TownPrint";
import { CameAlong, hasNews } from "./day/Calendar";
import { Answers, Broken, WhatHappened } from "./day/Dock";
import { Eight } from "./day/Eight";
import { OnePlan } from "./day/OnePlan";
import { Owned } from "./day/Owned";
import { count } from "./day/words";

type Props = {
  app: DayApp;
  /** the plan to open as soon as it is ready */
  first?: string | null;
  /** switch to another sample day */
  other?(sample: string): void;
};

/** One day on one screen. It is whole, then something breaks it, then there are eight of it, then you pick. */
export function DayPage({ app, first = null, other }: Props) {
  const [open, setOpen] = useState(first);
  const { state, plans } = app;
  const day = state?.day;
  const found = useMemo(() => (day ? problems(day) : []), [day]);
  // A plan you opened belongs to one round of eight. The next round starts at the list again.
  const round = useRef(plans !== null);
  useEffect(() => {
    if (round.current && plans === null) setOpen(null);
    round.current = plans !== null;
  }, [plans]);
  if (!state || !day) return <Opening />;

  const chosen = plans?.find((plan) => plan.key === open && plan.doing === null && !plan.failed) ?? null;
  const scene = chosen
    ? "plan"
    : plans
      ? "eight"
      : found.length
        ? "broken"
        : state.letters.length || tellsCalendar(app)
          ? "kept"
          : "whole";
  return (
    <div className={`day ${scene}`}>
      <Header>
        <button type="button" className="quiet" onClick={app.restart}>
          {state.sample ? "Start over" : "Another day"}
        </button>
      </Header>
      <main>
        {chosen ? (
          <InCopy plan={chosen}>
            <OnePlan app={app} real={day} plan={chosen} back={() => setOpen(null)} />
          </InCopy>
        ) : plans ? (
          <Eight app={app} real={day} plans={plans} open={setOpen} />
        ) : (
          <Today app={app} found={found} other={other} />
        )}
      </main>
    </div>
  );
}

/** A plan that asks nobody can still be news to your calendar. */
const tellsCalendar = ({ owning }: DayApp) => !!owning?.calendar && hasNews(owning.calendar.due);

/** Before the day is there. Mostly nobody sees this, so it only speaks up when it takes long. */
const Opening = () => (
  <div className="day whole">
    <Header />
    <main>
      <p className="opening" role="status">
        Opening the day
      </p>
    </main>
  </div>
);

function Today({ app, found, other }: { app: DayApp; found: Problem[]; other: Props["other"] }) {
  const { day, sample, letters, reading, unsure } = app.state!;
  const view = useMemo(() => viewOf(day, { found }), [day, found]);
  const trouble = new Set(found.flatMap((problem) => problem.things));
  const waiting = letters.some(({ asks, state }) => asks && (state === "held" || state === "sent"));
  const calendar = app.owning?.calendar;
  const isMailed = letters.some(({ mail }) => mail) && !letters.some(({ mail }) => mail === null);
  if (!day.things.length && !reading) return <Nothing app={app} />;
  return (
    <>
      <div className="say" aria-live="polite">
        {found.length ? (
          <>
            <h1>{day.wrong ?? "This day does not work yet."}</h1>
            <p>
              {trouble.size === 1
                ? "One thing no longer works."
                : `${count(trouble.size)} things no longer work.`}
            </p>
          </>
        ) : letters.length ? (
          <>
            <h1>{waiting ? "This is your day now." : "Your day holds again."}</h1>
            <p>
              {waiting
                ? sample
                  ? "The messages are out. This day is made up, so the app answers for everybody."
                  : isMailed
                    ? "Your mail is on its way. The answers land here."
                    : "Send each message on. The answers land here."
                : "Everybody you asked said yes."}
            </p>
          </>
        ) : tellsCalendar(app) ? (
          <>
            <h1>Your day holds again.</h1>
            <p>
              {calendar!.due.changes.length
                ? "Nobody else has to hear about it. Your calendar does."
                : "Nobody else has to hear about it."}
            </p>
          </>
        ) : (
          <>
            <h1>A full day, and it just about works.</h1>
            <p>
              {sample ? sample.says : "Nothing has gone wrong yet. When it does, say it here."}{" "}
              {sample && other && <Others now={sample.key} other={other} />}
            </p>
          </>
        )}
        {!letters.length &&
          unsure.map((one) => (
            <p key={one} className="unsure">
              {one}
            </p>
          ))}
        {!letters.length && calendar?.brought && <CameAlong brought={calendar.brought} />}
        {app.owning && <Owned owning={app.owning} state={app.state!} />}
      </div>
      <TownPrint id="real" view={view} fade={0.16} className="town" label={spoken(found, day.things.length)}>
        <Pins print="real" pins={thingPins(day, trouble)} />
      </TownPrint>
      {reading ? (
        <p className="dock reading" role="status">
          Reading what you wrote
        </p>
      ) : !app.state!.mine ? (
        <Guest />
      ) : found.length ? (
        <Broken found={found} solve={app.solve} undo={sample && !letters.length ? app.restart : null} />
      ) : letters.length || tellsCalendar(app) ? (
        <Answers app={app} />
      ) : (
        <WhatHappened app={app} />
      )}
    </>
  );
}

/** Somebody gave you a link to their day. */
const Guest = () => (
  <section className="dock broken" aria-label="Your visit">
    <p>You are looking at somebody else's day. It changes here as it changes for them.</p>
    <Link href="/new" className="go">
      Try it with my day
    </Link>
  </section>
);

/** Words or a calendar came in, and no day came out of them. */
const Nothing = ({ app }: { app: DayApp }) => (
  <div className="nothing">
    <h1>
      {app.owning?.calendar?.brought ? "Your calendar is empty that day." : "There was no day in that."}
    </h1>
    <p>Say what is on and when, like "standup at 9, lunch with Sam at 1, pick up Leo at 3".</p>
    {app.state!.unsure.map((one) => (
      <p key={one} className="unsure">
        {one}
      </p>
    ))}
    <button type="button" className="go" onClick={app.owning?.rephrase ?? app.restart}>
      Say it again
    </button>
  </div>
);

function Others({ now, other }: { now: string; other(sample: string): void }) {
  return (
    <span className="others">
      {SAMPLES.filter(({ key }) => key !== now).map(({ key, name }) => (
        <button key={key} type="button" className="quiet" onClick={() => other(key)}>
          {name}
        </button>
      ))}
    </span>
  );
}

const spoken = (found: Problem[], things: number) =>
  found.length
    ? `The day as a road through a town. The road is broken where the day does not work: ${found.map((one) => one.says).join(" ")}`
    : `The day as a road through a town, with ${things} stops from morning to night. The road is whole.`;
