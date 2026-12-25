import { problems, type Problem } from "day-rules";
import { useMemo, useState } from "react";
import type { DayApp } from "../live/types";
import { viewOf } from "../town/view";
import { Header } from "../ui/Header";
import { Pins, thingPins } from "../ui/Pins";
import { TownPrint } from "../ui/TownPrint";
import { Answers, Broken, WhatHappened } from "./day/Dock";
import { Eight } from "./day/Eight";
import { OnePlan } from "./day/OnePlan";

/** One day on one screen. It is whole, then something breaks it, then there are eight of it, then you pick. */
export function DayPage({ app, first = null }: { app: DayApp; first?: string | null }) {
  const [open, setOpen] = useState(first);
  const { state, plans } = app;
  const day = state?.day;
  const found = useMemo(() => (day ? problems(day) : []), [day]);
  if (!state || !day) return null;

  const chosen = plans?.find((plan) => plan.key === open && plan.doing === null) ?? null;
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
          <OnePlan app={app} real={day} plan={chosen} back={() => setOpen(null)} />
        ) : plans ? (
          <Eight app={app} real={day} plans={plans} open={setOpen} />
        ) : (
          <Today app={app} found={found} />
        )}
      </main>
    </div>
  );
}

function Today({ app, found }: { app: DayApp; found: Problem[] }) {
  const { day, sample, letters } = app.state!;
  const view = useMemo(() => viewOf(day, { found }), [day, found]);
  const trouble = new Set(found.flatMap((problem) => problem.things));
  const waiting = letters.filter((letter) => letter.asks && letter.state === "sent");
  return (
    <>
      <div className="say" aria-live="polite">
        {found.length ? (
          <>
            <h1>{day.wrong}</h1>
            <p>
              {trouble.size === 1 ? "One thing" : `${count(trouble.size)} things`} on today no longer work.
            </p>
          </>
        ) : letters.length ? (
          <>
            <h1>{waiting.length ? "This is your day now." : "Your day holds again."}</h1>
            <p>
              {waiting.length
                ? "The messages are out. Answers land here as they come in."
                : "Everybody you asked said yes."}
            </p>
          </>
        ) : (
          <>
            <h1>A full day, and it just about works.</h1>
            <p>{sample?.says}</p>
          </>
        )}
      </div>
      <TownPrint id="real" view={view} fade={0.16} className="town" label={spoken(found, day.things.length)}>
        <Pins print="real" pins={thingPins(day, trouble)} />
      </TownPrint>
      {found.length ? (
        <Broken found={found} solve={app.solve} undo={app.restart} />
      ) : letters.length ? (
        <Answers day={day} letters={letters} />
      ) : (
        <WhatHappened app={app} />
      )}
    </>
  );
}

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const count = (n: number) => WORDS[n] ?? String(n);
const spoken = (found: Problem[], things: number) =>
  found.length
    ? `The day as a road through a town. The road is broken where the day does not work: ${found.map((one) => one.says).join(" ")}`
    : `The day as a road through a town, with ${things} stops from morning to night. The road is whole.`;
