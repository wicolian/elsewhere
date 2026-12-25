import { promise, toTell, type Day, type TemperKey } from "day-rules";
import { useMemo } from "react";
import { InCopy } from "../../live/day";
import type { DayApp, Plan } from "../../live/types";
import { COPY_INKS } from "../../town/inks";
import { viewOf } from "../../town/view";
import { TownPrint } from "../../ui/TownPrint";
import { Wishes } from "./Asked";
import { Tell } from "./Dock";
import { agree, count, daysOf, gist, people } from "./words";

type EightProps = {
  app: DayApp;
  real: Day;
  plans: Plan[];
  open(key: string): void;
  back(): void;
  /** there is somebody else who could help, or you want it another way: say so, and all eight try again */
  help(says: string): void;
  takeBack(wish: string): void;
};

/** Eight live copies of the day, each being fixed in its own way. */
export function Eight({ app, real, plans, open, back, help, takeBack }: EightProps) {
  const ready = plans.filter((plan) => plan.doing === null).length;
  const done = ready === plans.length;
  const days = useMemo(() => daysOf(plans), [plans]);
  const work = days.filter(({ plan }) => !plan.failed && !plan.problems.length).length;
  return (
    <>
      <div className="say" aria-live="polite">
        <h1>
          {!done
            ? "Eight ways through this day."
            : work
              ? `${count(work)} ${work === 1 ? "day" : "days"} that still ${work === 1 ? "works" : "work"}.`
              : "No plan saves all of this day."}
        </h1>
        <p>
          {!done
            ? `Each is a live copy of your day, being fixed right now. ${ready} of ${plans.length} are ready.`
            : work
              ? "Open the one that feels right. Nothing has changed yet, and nobody has been told."
              : `${nearest(days.map(({ plan }) => plan))} Is there somebody who is not in it yet?`}
        </p>
        {app.state!.unsure.map((one) => (
          <p key={one} className="unsure">
            {one}
          </p>
        ))}
        <Wishes app={app} takeBack={takeBack} />
        <button type="button" className="quiet" onClick={back}>
          Back to the broken day
        </button>
      </div>
      {done && !work && app.state!.mine && (
        <section className="dock ask own help" aria-labelledby="help">
          <h2 id="help">Who could help?</h2>
          <Tell tell={help} act="Try again" label="Who could help?" hint="Tom, or my sister Ana after 2" />
        </section>
      )}
      <ol className="eight" data-of={days.length}>
        {days.map(({ plan, same }) => (
          <InCopy key={plan.key} plan={plan}>
            <Copy
              app={app}
              real={real}
              plan={plan}
              also={plan.changes.length ? agree(same) : null}
              others={days.map((day) => day.plan)}
              place={plans.indexOf(plan)}
              open={open}
              best={plan.rank === 1 && work > 0}
            />
          </InCopy>
        ))}
      </ol>
      {done && work > 0 && app.state!.mine && (
        <section className="dock ask own help" aria-labelledby="all-eight">
          <h2 id="all-eight">Tell all eight</h2>
          <Tell tell={help} act="Try again" label="Tell all eight" hint="Not Dad. Home by 5. Lunch stays" />
        </section>
      )}
    </>
  );
}

/** Not one of them works. Say how far they got, or what is in the way when they got nowhere. */
function nearest(plans: Plan[]): string {
  if (plans.length > 1) return "These come closest.";
  return plans[0]!.changes.length ? "This comes closest." : (plans[0]!.problems[0] ?? "");
}

type CopyProps = {
  app: DayApp;
  real: Day;
  plan: Plan;
  /** who else came to this day */
  also: string | null;
  /** all the days it is seen next to */
  others: Plan[];
  place: number;
  best: boolean;
  open(key: string): void;
};

function Copy({ app, real, plan, also, others, place, best, open }: CopyProps) {
  const day = app.usePlanDay(plan.key) ?? real;
  const view = useMemo(() => viewOf(day, { real }), [day, real]);
  const ink = COPY_INKS[place % COPY_INKS.length]!;
  const isThere = plan.doing === null && !plan.failed;
  const stuck = plan.problems[0] ?? plan.unkept[0]?.says;
  const misses = useMemo(
    () => (isThere ? (stuck ?? promise(plan.key as TemperKey, real, day)) : null),
    [isThere, stuck, plan.key, real, day],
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
          {plan.failed ? "No day that works this way." : (plan.doing ?? gist(plan, others))}
        </span>
        {isThere && plan.changes.length > 0 && (
          <span className="ask">{people(real, plan, toTell(real, day))}</span>
        )}
        {also && <span className="ask">{also}</span>}
      </button>
    </li>
  );
}
