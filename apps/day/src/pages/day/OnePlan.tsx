import { clock, problems, pull, type Day } from "day-rules";
import { useState } from "react";
import type { DayApp, Plan } from "../../live/types";
import { Notice } from "../../ui/Notice";
import { Change } from "./Change";
import { Landscape, Where } from "./Landscape";
import { Planner } from "./Planner";
import { Review } from "./Review";
import type { Move } from "./Signs";
import { madeBy } from "./words";

type Props = { app: DayApp; real: Day; plan: Plan; straight?: boolean; back(): void };
export function OnePlan({ app, real, plan, straight = false, back }: Props) {
  const { mine } = app.state!;
  const day = app.usePlanDay(plan.key);
  const clashes = app.useClashes(plan.key);
  const [minute, walk] = useState(720);
  const [picked, pick] = useState<string>();
  const [review, show] = useState(straight);
  const [error, warn] = useState<string | null>(null);
  const [undo, remember] = useState<Move>();
  if (!day)
    return (
      <main className="opening" role="status">
        Opening the plan
      </main>
    );
  const found = problems(day, real);
  const why = found[0]?.says ?? plan.problems[0];
  const change = (name: string, args: Record<string, unknown>) => app.pull(plan.key, name, args);
  if (review && mine && !why)
    return <Review app={app} real={real} day={day} plan={plan} clashes={clashes} back={() => show(false)} />;
  const move = async ({ key, minute: start }: Move, reverse = false) => {
    const thing = day.things.find((t) => t.key === key);
    if (!thing || start === thing.start) return;
    const args = { thing: key, start };
    try {
      const check = pull(day, "move", args);
      const more = problems(check.day, real);
      if (more.length > found.length) return warn(more[0]!.says);
      const trouble = await change("move", args);
      if (trouble) return warn(trouble);
      remember(reverse ? undefined : { key, minute: thing.start });
      walk(start);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Try another time.");
    }
  };
  return (
    <main className="open-plan">
      <div className="day-heading">
        <button className="quiet return" onClick={back}>
          All plans
        </button>
        <h1>{plan.name}</h1>
        <p role="status">
          {plan.doing ?? (mine ? "Drag a building to change its time." : "Walk through the plan.")}
        </p>
      </div>
      <Landscape
        id={plan.key}
        view="plan"
        day={day}
        real={real}
        minute={minute}
        walk={walk}
        pick={(t) => pick(t.key)}
        move={mine ? move : undefined}
      />
      <Where day={day} minute={minute} />
      {why && (
        <p className="warning" role="status">
          {why}
        </p>
      )}
      {!why && plan.unkept.map(({ wish, says }) => <p key={wish}>{says}</p>)}
      {!why && plan.untrue && <p>{plan.untrue}</p>}
      <div className="with-planner">
        <div className="keep">
          {undo && mine && (
            <button className="quiet" onClick={() => void move(undo, true)}>
              Undo move
            </button>
          )}
          {mine && (
            <button className="go" onClick={() => show(true)} disabled={!!why || plan.doing !== null}>
              Keep this plan
            </button>
          )}
        </div>
        <Planner app={app} plan={plan} day={day} tell={warn} />
      </div>
      <p className="made-by">{madeBy(plan)}</p>
      {picked && mine && (
        <Change
          key={picked}
          thing={picked}
          day={day}
          pull={change}
          wrong={found.find((f) => f.things.includes(picked))?.says ?? null}
          close={() => pick(undefined)}
        />
      )}
      {picked && !mine && (
        <button className="quiet" onClick={() => pick(undefined)}>
          {day.things.filter((t) => t.key === picked).map((t) => t.title + " at " + clock(t.start))}. Close
        </button>
      )}
      <Notice says={error} close={() => warn(null)} />
    </main>
  );
}
