import { agree, clock, nameThing, problems, pull, upper, type Day, type Thing } from "day-rules";
import { useEffect, useRef, useState } from "react";
import type { DayApp, Plan } from "../../live/types";
import { Notice } from "../../ui/Notice";
import { checkFirst, planName } from "./captions";
import { Change } from "./Change";
import { Landscape, Where } from "./Landscape";
import { Planner, speaks } from "./Planner";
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
  // Whatever moved, by hand or because they said so: go and look at it.
  const last = useRef<Day>(undefined);
  useEffect(() => {
    const was = last.current;
    last.current = day;
    const moved = was && day?.things.find((thing) => hasMoved(thing, was));
    if (moved) walk(moved.start);
  }, [day]);
  if (!day)
    return (
      <main className="opening" role="status">
        Opening the plan
      </main>
    );
  const found = problems(day, real);
  const why = found[0]?.says ?? plan.problems[0];
  /** While it still thinks its day is half done, and nobody needs to read what is wrong with that. */
  const wrong = plan.doing === null ? why : undefined;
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
      // What was wrong already is not the reason.
      const fresh = more.filter(({ says }) => !found.some((old) => old.says === says));
      if (more.length > found.length)
        return warn((fresh.find(({ things }) => things.includes(key)) ?? fresh[0])!.says);
      const trouble = await change("move", args);
      if (trouble) return warn(trouble);
      remember(reverse ? undefined : { key, minute: thing.start });
      walk(start);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Try another time.");
    }
  };
  const undone = undo && day.things.find(({ key }) => key === undo.key);
  return (
    <main className="open-plan">
      <div className="day-heading">
        <button className="quiet return" onClick={back}>
          All plans
        </button>
        <h1>{plan.doing === null ? planName(real, day, plan) : plan.name}</h1>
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
      {wrong && !speaks(app) && (
        <p className="warning" role="status">
          {wrong}
        </p>
      )}
      {!wrong && plan.doing === null && checkFirst(real, day) && <p>{checkFirst(real, day)}</p>}
      {!why && plan.unkept.map(({ wish, says }) => <p key={wish}>{says}</p>)}
      <p className="made-by">{madeBy(plan)}</p>
      <div className="with-planner">
        <div className="keep">
          {undone && mine && (
            <p className="moved">
              {upper(nameThing(undone))} {agree(undone, "is")} at {clock(undone.start)} now.
              <button className="quiet" onClick={() => void move(undo!, true)}>
                Undo move
              </button>
            </p>
          )}
          {mine && (
            <button
              className="go"
              aria-label="Keep this plan"
              onClick={() => show(true)}
              disabled={!!why || plan.doing !== null}
            >
              Keep<span className="wide">this plan</span>
            </button>
          )}
        </div>
        <Planner app={app} plan={plan} real={real} day={day} why={wrong} tell={warn} />
      </div>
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

const hasMoved = (thing: Thing, { things }: Day) => {
  const was = things.find(({ key }) => key === thing.key);
  return (
    !thing.light &&
    was !== undefined &&
    (was.start !== thing.start || was.state !== thing.state || was.where !== thing.where)
  );
};
