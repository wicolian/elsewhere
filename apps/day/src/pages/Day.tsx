import { SAMPLES, problems, type Problem } from "day-rules";
import { useMemo, useState } from "react";
import { InCopy } from "../live/day";
import type { DayApp } from "../live/types";
import { viewOf } from "../town/view";
import { Header } from "../ui/Header";
import { Pins, thingPins } from "../ui/Pins";
import { TownPrint } from "../ui/TownPrint";
import { Answers, Broken, WhatHappened } from "./day/Dock";
import { Eight } from "./day/Eight";
import { OnePlan } from "./day/OnePlan";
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
  if (!state || !day) return <Opening />;

  const chosen = plans?.find((plan) => plan.key === open && plan.doing === null && !plan.failed) ?? null;
  const scene = chosen
    ? "plan"
    : plans
      ? "eight"
      : found.length
        ? "broken"
        : state.letters.length
          ? "kept"
          : "whole";
  return (
    <div className={`day ${scene}`}>
      <Header>
        <button type="button" className="quiet" onClick={app.restart}>
          Start over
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
  const { day, sample, letters } = app.state!;
  const view = useMemo(() => viewOf(day, { found }), [day, found]);
  const trouble = new Set(found.flatMap((problem) => problem.things));
  const waiting = letters.some((letter) => letter.asks && letter.state === "sent");
  return (
    <>
      <div className="say" aria-live="polite">
        {found.length ? (
          <>
            <h1>{day.wrong ?? "Today does not work yet."}</h1>
            <p>
              {trouble.size === 1
                ? "One thing on today no longer works."
                : `${count(trouble.size)} things on today no longer work.`}
            </p>
          </>
        ) : letters.length ? (
          <>
            <h1>{waiting ? "This is your day now." : "Your day holds again."}</h1>
            <p>
              {waiting
                ? sample
                  ? "The messages are out. This day is made up, so the app answers for everybody."
                  : "Send each message on. The answers land here."
                : "Everybody you asked said yes."}
            </p>
          </>
        ) : (
          <>
            <h1>A full day, and it just about works.</h1>
            <p>
              {sample?.says} {sample && other && <Others now={sample.key} other={other} />}
            </p>
          </>
        )}
      </div>
      <TownPrint id="real" view={view} fade={0.16} className="town" label={spoken(found, day.things.length)}>
        <Pins print="real" pins={thingPins(day, trouble)} />
      </TownPrint>
      {found.length ? (
        <Broken found={found} solve={app.solve} undo={letters.length ? null : app.restart} />
      ) : letters.length ? (
        <Answers day={day} letters={letters} own={!sample} />
      ) : (
        <WhatHappened app={app} />
      )}
    </>
  );
}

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
