import { problems } from "day-rules";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useLocalDay } from "../../live/local";
import type { DayApp, Plan } from "../../live/types";
import { COPY_INKS } from "../../town/inks";
import { viewOf } from "../../town/view";
import { usePress } from "../../ui/Paper";
import { Pins, thingPins } from "../../ui/Pins";
import { TownPrint } from "../../ui/TownPrint";
import { gist } from "../day/words";
import type { Given } from "../New";

const BROKE = "fever";

/** The whole idea in five seconds: a day, it breaks, eight copies peel off it and mend. Worked out live, not a film. */
export function Hero() {
  const app = useLocalDay();
  const latest = useRef(app);
  latest.current = app;
  const press = usePress();
  useEffect(() => {
    if (!press) return;
    const calm = press.calm;
    const acts = [
      setTimeout(() => latest.current.shock(BROKE), calm ? 0 : 1500),
      setTimeout(() => latest.current.solve(), calm ? 50 : 3300),
    ];
    return () => acts.forEach(clearTimeout);
  }, [press]);

  const { day } = app.state!;
  const found = useMemo(() => problems(day), [day]);
  const view = useMemo(() => viewOf(day, { found }), [day, found]);
  const trouble = useMemo(() => new Set(found.flatMap((problem) => problem.things)), [found]);
  return (
    <section className="hero">
      <h1>
        <span>Your day just fell apart.</span> <span>Here are eight that still work.</span>
      </h1>
      <div className="pitch">
        <p>
          Say what went wrong. Eight AIs each fix your whole day, each in its own live copy of it. Walk into
          one, change it, make it real. Until you do, nothing moves and nobody is told.
        </p>
        <div className="ways">
          <Link href="/demo" className="go">
            Break this day yourself
          </Link>
        </div>
      </div>
      <MyDay />
      <TownPrint
        id="real"
        view={view}
        fade={0.1}
        className="town"
        label="A day drawn as a road through a paper town. The road breaks where the day does not work any more."
      >
        <Pins print="real" pins={thingPins(day, trouble)} />
      </TownPrint>
      <ol className="strip" aria-label="Eight days that still work">
        {Array.from({ length: 8 }, (_, place) => (
          <li key={place}>{app.plans && <Stamp app={app} plan={app.plans[place]!} place={place} />}</li>
        ))}
      </ol>
      <p className="note">
        {day.wrong ?? "A made-up day."} Your browser is working these eight out right now, with the same rules
        that check the AIs.
      </p>
    </section>
  );
}

/** The other way in: your own day, in one line. The page behind it takes over from here. */
function MyDay() {
  const [text, setText] = useState("");
  const [, go] = useLocation();
  return (
    <form
      className="tell"
      onSubmit={(event) => {
        event.preventDefault();
        go("/new", { state: { said: text.trim() } satisfies Given });
      }}
    >
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label="Your own day"
        placeholder="Or type your own: 9 standup, 11 dentist, pick up Leo at 3"
        maxLength={1200}
      />
      <button type="submit" className="quiet">
        Use my day
      </button>
    </form>
  );
}

function Stamp({ app, plan, place }: { app: DayApp; plan: Plan; place: number }) {
  const real = app.state!.day;
  const day = app.usePlanDay(plan.key) ?? real;
  const view = useMemo(() => viewOf(day, { real }), [day, real]);
  const ink = COPY_INKS[place]!;
  return (
    <Link
      href={`/demo?broke=${BROKE}&open=${plan.key}`}
      style={{ "--copy": ink } as React.CSSProperties}
      title={plan.doing === null ? gist(plan, app.plans!) : undefined}
    >
      <TownPrint
        id={plan.key}
        view={view}
        ink={ink}
        full={0}
        order={place + 1}
        wait={place * 0.09}
        from="real"
        className="small"
        label=""
      />
      <b>{plan.name}</b>
    </Link>
  );
}
