import { type Day } from "day-rules";
import { useMemo } from "react";
import { arrange, bounds, type Span } from "../../land";
import { useTrack } from "../../land/Stage";
import { InCopy } from "../../live/day";
import type { DayApp, Plan } from "../../live/types";
import { Steer } from "./Asked";
import { Care } from "./Care";
import { Tell } from "./Dock";
import { Ruler } from "./Ruler";
import { canBeKept, cost } from "./captions";
import { rowBox, useSize } from "./measure";
import { daysOf, madeBy } from "./words";

type Props = {
  app: DayApp;
  real: Day;
  plans: Plan[];
  open(key: string): void;
  back(): void;
  help(says: string): void;
  takeBack(wish: string): void;
};
export function Eight(props: Props) {
  const { plans, app, real, back, help, takeBack } = props;
  const ready = plans.filter((p) => p.doing === null).length;
  const done = ready === plans.length;
  const rows = useMemo(() => daysOf(plans), [plans]);
  const successes = rows.filter(({ plan }) => !plan.failed && !plan.problems.length);
  const { width, height } = useSize();
  const box = rowBox(width, height, rows.length);
  const span = useMemo(() => bounds([real]), [real]);
  const replay = plans.some((p) => p.earlier);
  const ai = plans.filter((p) => p.by === "ai" && !p.earlier).length;
  const byModel = plans.filter((p) => p.by !== "rules").length,
    finished = plans.length - ai;
  const summary = replay
    ? "Includes recorded AI runs"
    : !byModel
      ? "Planned by rules"
      : finished
        ? ai
          ? `${ai} by AI, ${finished} by rules`
          : "Eight AI planners, finished by rules"
        : "Eight AI planners";
  const never = new Set(
    plans.flatMap(({ unkept }) => unkept.filter((one) => !canBeKept(one)).map(({ wish }) => wish)),
  );
  const lost = (real.wishes ?? []).filter(({ key }) => never.has(key)).map(({ says }) => says);
  return (
    <main className="comparison">
      <div className="compare-head">
        <div aria-live="polite">
          <h1>
            {done
              ? successes.length
                ? "Choose a plan"
                : "Still a conflict"
              : `${ready} of ${plans.length} ready`}
          </h1>
          <p>{summary}. Colour shows changes.</p>
          {!!lost.length && <p className="warning">No plan can keep to this: {lost.join(", ")}</p>}
        </div>
        <Steer app={app} takeBack={takeBack} tell={done && successes.length ? help : undefined} />
        <div className="another">
          {app.state!.sample && app.state!.mine && (
            <button className="quiet" onClick={app.restart}>
              Other troubles
            </button>
          )}
          <button className="quiet" onClick={back}>
            Back to your day
          </button>
        </div>
      </div>
      {done && !successes.length && app.state!.mine && (
        <Tell tell={help} act="Try again" label="Who could help?" hint="Who could help?" />
      )}
      <section aria-label="Plans" className="rows">
        {!box.mobile && (
          <div className="times" style={{ marginLeft: box.names }}>
            <Ruler span={span} land={box.land} table />
          </div>
        )}
        {rows.map(({ plan, same }, i) => (
          <InCopy plan={plan} key={plan.key}>
            <Row {...props} plan={plan} same={same.length} box={box} span={span} order={i} />
          </InCopy>
        ))}
      </section>
    </main>
  );
}

type RowProps = Props & {
  plan: Plan;
  same: number;
  box: ReturnType<typeof rowBox>;
  span: Span;
  order: number;
};
function Row({ app, real, plan, same, box, span, order, plans, open }: RowProps) {
  const day = app.usePlanDay(plan.key) ?? real;
  const { land, line, names, w, mobile } = box;
  const model = useMemo(() => arrange(land, day, { real, span }), [day, real, span, w, line]);
  const ref = useTrack({ model, id: plan.key, view: "row", order });
  const pending = plan.doing !== null;
  const says = plan.doing ?? cost(day, plan, plans);
  return (
    <article
      data-planner={plan.earlier ? "recorded" : plan.by}
      data-plan={plan.key}
      className={"plan-row" + (pending ? " working" : "")}
      style={{ height: line }}
    >
      <button disabled={pending || plan.failed} onClick={() => open(plan.key)} title={madeBy(plan)}>
        <span className="row-name" style={{ width: mobile ? "100%" : names }}>
          <strong>{plan.name}</strong>
          <span
            className={!pending && (plan.problems.length || plan.unkept.some(canBeKept)) ? "warning" : ""}
          >
            {says}
          </span>
          {same > 0 && <small>{same === 1 ? "One more agrees" : same + " more agree"}</small>}
          <span className="unseen">
            {madeBy(plan)} {plan.changes.map((c) => c.says).join(" ")}
          </span>
        </span>
      </button>
      <div className="mini" ref={ref} style={{ left: names, width: w }}>
        <Care row model={model} />
      </div>
    </article>
  );
}
