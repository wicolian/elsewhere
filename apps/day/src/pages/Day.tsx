import { SAMPLES, nameOf, needsPlan, problems, type Day, type Problem } from "day-rules";
import { useEffect, useMemo, useRef } from "react";
import { Link } from "wouter";
import { InCopy } from "../live/day";
import type { DayApp, DayState } from "../live/types";
import { viewOf } from "../town/view";
import { Header } from "../ui/Header";
import { Pins, thingPins } from "../ui/Pins";
import { TownPrint } from "../ui/TownPrint";
import { CameAlong, hasNews } from "./day/Calendar";
import { Choose, Questions, Wishes } from "./day/Asked";
import { Answers, Broken, WhatHappened } from "./day/Dock";
import { Eight } from "./day/Eight";
import { OnePlan } from "./day/OnePlan";
import { Owned } from "./day/Owned";
import { EIGHT, useSee } from "./day/see";
import { count, isYours } from "./day/words";

type Props = {
  app: DayApp;
  /** switch to another sample day */
  other?(sample: string): void;
};

/** One day on one screen. It is whole, then something breaks it, then there are eight of it, then you pick. */
export function DayPage({ app, other }: Props) {
  const { state, plans } = app;
  const [see, look] = useSee(plans);
  const day = state?.day;
  const found = useMemo(() => (day ? problems(day) : []), [day]);
  // You asked for eight days, so that is where you go as soon as they are there.
  const asked = useRef(false);
  useEffect(() => {
    if (!plans || !asked.current) return;
    asked.current = false;
    look(EIGHT);
  });
  const solve = () => {
    if (plans) return look(EIGHT);
    asked.current = true;
    app.solve();
  };
  // Somebody else can help, so all eight go again as soon as the day knows about them.
  const again = useRef<number | null>(null);
  const help = (who: string) => {
    again.current = known(day!);
    app.tell(who);
  };
  const takeBack = (wish: string) => {
    again.current = 0;
    app.takeBack(wish);
  };
  useEffect(() => {
    if (again.current === null || plans || !state || state.reading) return;
    const isHeard = !state.unsure.length || known(state.day) > again.current;
    again.current = null;
    if (needsPlan(state.day) && isHeard) solve();
  });
  if (!state || !day) return <Opening />;

  // Somebody who may only look comes along with whoever has the day.
  const at = see ?? (state.mine ? null : EIGHT);
  const chosen = plans?.find((plan) => plan.key === at && plan.doing === null && !plan.failed) ?? null;
  const scene = chosen
    ? "plan"
    : plans && at
      ? "eight"
      : found.length
        ? "broken"
        : isKept(state) || tellsCalendar(app)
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
            <OnePlan app={app} real={day} plan={chosen} back={() => look(EIGHT)} />
          </InCopy>
        ) : plans && at ? (
          <Eight
            app={app}
            real={day}
            plans={plans}
            open={look}
            back={() => look(null)}
            help={help}
            takeBack={takeBack}
          />
        ) : (
          <Today app={app} found={found} other={other} solve={solve} />
        )}
      </main>
    </div>
  );
}

/** Goes up when somebody comes in, or says when they are busy, or you ask for something. */
const known = ({ people, blocks, wishes = [] }: Day) => people.length + blocks.length + wishes.length;
/** You picked a plan, and somebody has to hear about it. */
const isKept = ({ letters, yours }: DayState) => letters.length + yours.length > 0;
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

type TodayProps = Props & { found: Problem[]; solve(): void };

function Today({ app, found, other, solve }: TodayProps) {
  const { day, sample, letters, reading, unsure, questions, choice } = app.state!;
  // While something is not clear, nobody may say that the day works.
  const isClear = !reading && !unsure.length && !questions.length;
  const view = useMemo(() => viewOf(day, { found }), [day, found]);
  const trouble = new Set(found.flatMap((problem) => problem.things));
  const calendar = app.owning?.calendar;
  // It works, and it is not what they asked for.
  const wants = useMemo(() => needsPlan(day), [day]);
  if (!day.things.length && !reading) return <Nothing app={app} />;
  return (
    <>
      <div className="say" aria-live="polite">
        {found.length ? (
          <>
            <h1>{day.wrong ?? "This day does not work yet."}</h1>
            <p>{troubles(trouble.size, day.wrong !== null)}</p>
            <Wrote state={app.state!} />
          </>
        ) : isKept(app.state!) ? (
          <Kept state={app.state!} />
        ) : tellsCalendar(app) ? (
          <>
            <h1>Your day holds again.</h1>
            <p>
              {calendar!.due.changes.length
                ? "Nobody else has to hear about it. Your calendar does."
                : "Nobody else has to hear about it."}
            </p>
          </>
        ) : day.wrong ? (
          <>
            <h1>{day.wrong}</h1>
            {isClear ? (
              <p>Your day works all the same, and nobody has to hear about it.</p>
            ) : (
              !reading && <p>I can't tell yet what this does to your day.</p>
            )}
          </>
        ) : !isClear ? (
          <h1>This is what I have so far.</h1>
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
        <Questions app={app} />
        <Wishes app={app} />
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
      ) : choice ? (
        <Choose app={app} />
      ) : found.length || (wants && !isKept(app.state!)) ? (
        <Broken app={app} found={found} solve={solve} />
      ) : isKept(app.state!) || tellsCalendar(app) ? (
        <Answers app={app} />
      ) : (
        <WhatHappened app={app} />
      )}
    </>
  );
}

/** A day that was typed like this has never worked, so nothing in it can work no longer. */
const troubles = (n: number, isBroken: boolean) =>
  n === 1
    ? `One thing ${isBroken ? "no longer works" : "does not work yet"}.`
    : `${count(n)} things ${isBroken ? "no longer work" : "do not work yet"}.`;

/** Why somebody said no, in their own words. */
function Wrote({ state: { day, letters } }: { state: DayState }) {
  return letters.map(({ to, state, note }) => {
    const name = nameOf(day, to);
    return state === "no" && note && day.wrong?.includes(name) ? (
      <p key={to} className="wrote">
        <b>{name}</b> wrote: “{note}”
      </p>
    ) : null;
  });
}

/** The day works again, and how far the messages have got. */
function Kept({ state: { sample, letters, yours } }: { state: DayState }) {
  const asked = letters.filter(({ asks }) => asks);
  const isWaiting = asked.some(({ state }) => state === "held" || state === "sent");
  const isYourTurn = yours.some(({ done }) => !done) || (!sample && letters.some(isYours));
  if (!isWaiting)
    return (
      <>
        <h1>Your day holds again.</h1>
        <p>
          {asked.length ? "Everybody you asked said yes." : "Nobody has to say yes to it."}
          {isYourTurn && " Some people still have to hear about it from you."}
        </p>
      </>
    );
  return (
    <>
      <h1>This is your day now.</h1>
      <p>
        {sample
          ? "The messages are out. This day is made up, so the app answers for everybody."
          : letters.some(isYours)
            ? "Send each message on. The answers land here."
            : "Your messages are out. The answers land here."}
      </p>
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
