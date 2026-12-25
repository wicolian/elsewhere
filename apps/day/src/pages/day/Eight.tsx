import { promise, toTell, type Day, type TemperKey } from "day-rules";
import { useMemo } from "react";
import { InCopy } from "../../live/day";
import type { DayApp, Plan } from "../../live/types";
import { COPY_INKS } from "../../town/inks";
import { viewOf } from "../../town/view";
import { TownPrint } from "../../ui/TownPrint";
import { count, gist, people } from "./words";

type EightProps = { app: DayApp; real: Day; plans: Plan[]; open(key: string): void; back(): void };

/** Eight live copies of the day, each being fixed in its own way. */
export function Eight({ app, real, plans, open, back }: EightProps) {
  const ready = plans.filter((plan) => plan.doing === null).length;
  const done = ready === plans.length;
  // The order changes once, when all are done: moving targets are hard to read and harder to tap.
  const order = done ? [...plans].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)) : plans;
  const work = plans.filter((plan) => !plan.failed).length;
  return (
    <>
      <div className="say" aria-live="polite">
        <h1>
          {done
            ? `${count(work)} ${work === 1 ? "day" : "days"} that still ${work === 1 ? "works" : "work"}.`
            : "Eight ways through this day."}
        </h1>
        <p>
          {done
            ? "Open the one that feels right. Nothing has changed yet, and nobody has been told."
            : `Each is a live copy of your day, being fixed right now. ${ready} of ${plans.length} work again.`}
        </p>
        <button type="button" className="quiet" onClick={back}>
          Back to the broken day
        </button>
      </div>
      <ol className="eight">
        {order.map((plan) => (
          <InCopy key={plan.key} plan={plan}>
            <Copy
              app={app}
              real={real}
              plan={plan}
              place={plans.indexOf(plan)}
              open={open}
              best={plan.rank === 1}
            />
          </InCopy>
        ))}
      </ol>
    </>
  );
}

type CopyProps = {
  app: DayApp;
  real: Day;
  plan: Plan;
  place: number;
  best: boolean;
  open(key: string): void;
};

function Copy({ app, real, plan, place, best, open }: CopyProps) {
  const day = app.usePlanDay(plan.key) ?? real;
  const view = useMemo(() => viewOf(day, { real }), [day, real]);
  const ink = COPY_INKS[place % COPY_INKS.length]!;
  const isThere = plan.doing === null && !plan.failed;
  const misses = useMemo(
    () => (isThere ? promise(plan.key as TemperKey, real, day) : null),
    [isThere, plan.key, real, day],
  );
  return (
    <li className="copy" style={{ "--copy": ink } as React.CSSProperties}>
      <button type="button" onClick={() => open(plan.key)} disabled={!isThere}>
        <TownPrint
          id={plan.key}
          view={view}
          ink={ink}
          full={0}
          order={place + 1}
          wait={place * 0.07}
          from="real"
          className="small"
          label={`${plan.name}: ${plan.changes.map((change) => change.says).join(" ")}`}
        />
        <span className="who">
          <b>{plan.name}</b>
          {best && <em>A good place to start</em>}
        </span>
        {misses && <span className="but">{misses}</span>}
        <span className="what">
          {plan.failed ? "No day that works this way." : (plan.doing ?? gist(plan, app.plans ?? []))}
        </span>
        {isThere && <span className="ask">{people(real, plan, toTell(real, day))}</span>}
      </button>
    </li>
  );
}
