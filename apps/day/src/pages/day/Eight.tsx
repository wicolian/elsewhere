import { type Day } from "day-rules";
import { useMemo, useState } from "react";
import { arrange, bounds, type Span } from "../../land";
import { useTrack } from "../../land/Stage";
import { InCopy } from "../../live/day";
import type { DayApp, Plan } from "../../live/types";
import { Steer } from "./Asked";
import { Care } from "./Care";
import { Tell } from "./Dock";
import { Ruler } from "./Ruler";
import { askedIn, canBeKept, cost, reasons } from "./captions";
import { rowBox, topBox, useSize } from "./measure";
import { useStill } from "./still";
import { bestOf, count, isCompared, madeBy, sameAs } from "./words";

type Props = {
  app: DayApp;
  real: Day;
  plans: Plan[];
  /** who just said that they can't, in a sentence */
  without: string | null;
  /** `isSure`: on to the messages */
  open(key: string, isSure?: boolean): void;
  back(): void;
  help(says: string): void;
  takeBack(wish: string): void;
};
export function Eight(props: Props) {
  const { plans, app, real, without, back, help, takeBack } = props;
  const ready = plans.filter((p) => p.doing === null).length;
  const done = isCompared(plans);
  // It stays on top while the eight work on something you asked, so the page does not jump under your finger.
  const [best, pick] = useState<string>();
  // Our pick is there before the last ones have made theirs different. Nobody has to wait for those.
  const early = done ? undefined : plans.find((p) => p.isFirst && p.doing === null);
  const now = done ? bestOf(plans)?.key : (early?.key ?? best);
  if (now !== best) pick(now);
  // Two that came to the same day try again. The count does not run backwards for that.
  const [wasFull, fill] = useState(false);
  const isFull = !done && (wasFull || ready === plans.length);
  if (isFull !== wasFull) fill(isFull);
  const first = plans.find(({ key }) => key === now);
  const { width, height } = useSize();
  const box = rowBox(width, height, plans.length);
  const { list, isAway, up } = useStill(!!first);
  const span = useMemo(() => bounds([real]), [real]);
  const never = new Set(
    plans.flatMap(({ unkept }) => unkept.filter((one) => !canBeKept(one)).map(({ wish }) => wish)),
  );
  const lost = (real.wishes ?? []).filter(({ key }) => never.has(key)).map(({ says }) => says);
  const mine = app.state!.mine;
  return (
    <main className="comparison">
      <div className="compare-head">
        <div aria-live="polite">
          <h1>
            {without && <span>{without} </span>}
            {!done && !early
              ? isFull
                ? "Making all eight different"
                : `${ready} of ${plans.length} ready`
              : first
                ? without
                  ? "Do this instead."
                  : "Here is your day, fixed."
                : "Still a conflict"}
          </h1>
          <p>
            {early ? others(plans.length - ready) : whoPlanned(plans)}. Colour shows changes, red shows what
            goes.
          </p>
          {!!lost.length && <p className="warning">No plan can keep to this: {lost.join(", ")}</p>}
        </div>
        <div className="another">
          {app.state!.sample && mine && (
            <button className="quiet" onClick={app.restart}>
              Other troubles
            </button>
          )}
          <button className="quiet" onClick={back}>
            Back to your day
          </button>
        </div>
      </div>
      {done && !first && mine && (
        <Tell tell={help} act="Try again" label="Who could help?" hint="Who could help?" />
      )}
      {first && (
        <InCopy plan={first} key={first.key}>
          <Best {...props} plan={first} span={span} />
        </InCopy>
      )}
      <Steer app={app} takeBack={takeBack} tell={done && first ? help : undefined} />
      <section aria-label="Plans" className="rows" {...list}>
        {first && <h2>All {count(plans.length).toLowerCase()} plans</h2>}
        {!box.mobile && (
          <div className="times" style={{ marginLeft: box.names }}>
            <Ruler span={span} land={box.land} table />
          </div>
        )}
        {plans.map((plan, i) => (
          <InCopy plan={plan} key={plan.key}>
            <Row {...props} plan={plan} isPick={plan === first} box={box} span={span} order={i} />
          </InCopy>
        ))}
      </section>
      {isAway && (
        <button type="button" className="go up" onClick={up}>
          See our pick
        </button>
      )}
    </main>
  );
}

const others = (busy: number) =>
  busy > 0
    ? `${count(busy)} ${busy === 1 ? "planner still makes its plan" : "planners still make theirs"} different`
    : "Looking at all eight once more";

function whoPlanned(plans: Plan[]): string {
  if (plans.some((p) => p.earlier)) return "Includes recorded AI runs";
  if (plans.every((p) => p.by === "rules")) return "Planned by rules";
  const ai = plans.filter((p) => p.by === "ai").length;
  if (ai === plans.length) return "Eight AI planners";
  return ai ? `${ai} by AI, ${plans.length - ai} by rules` : "Eight AI planners, finished by rules";
}

const agree = (same: number) =>
  same === 1 ? "One more planner agrees" : `${count(same)} more planners agree`;

type OneProps = Props & { plan: Plan; span: Span };

/** The one we would keep, with the reasons next to it. One tap from here to the messages. */
function Best({ app, real, plan, plans, span, open }: OneProps) {
  const day = app.usePlanDay(plan.key) ?? real;
  const { width } = useSize();
  const box = topBox(width);
  const { land, w, line } = box;
  const model = useMemo(() => arrange(land, day, { real, span }), [day, real, span, w]);
  const ref = useTrack({ model, id: plan.key, view: "row" });
  const pending = plan.doing !== null;
  const missed = plan.unkept.find(canBeKept);
  const same = sameAs(plan, plans);
  return (
    <article className={"best" + (pending ? " working" : "")} data-plan={plan.key}>
      <div className="why">
        <h2>{plan.name}</h2>
        {pending ? (
          <p role="status">{plan.doing}</p>
        ) : (
          <dl>
            {reasons(real, day, plan).map(({ label, says }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{says}</dd>
              </div>
            ))}
          </dl>
        )}
        {missed && <p className="warning">{missed.says}</p>}
        {same > 0 && <p>{agree(same)}</p>}
      </div>
      <div className="take">
        {app.state!.mine && (
          <button className="go" disabled={pending} onClick={() => open(plan.key, true)}>
            Keep this plan
          </button>
        )}
        <button className="secondary" disabled={pending} onClick={() => open(plan.key)}>
          Look inside
        </button>
      </div>
      <div className="mini" ref={ref} style={{ width: w, height: line }}>
        <Care row model={model} />
      </div>
      <div className="times">
        <Ruler span={span} land={land} table />
      </div>
      <span className="unseen">{madeBy(plan)}</span>
    </article>
  );
}

type RowProps = OneProps & { isPick: boolean; box: ReturnType<typeof rowBox>; order: number };
/** Every plan keeps its row. The one we would keep is up there as well, and says so here. */
function Row({ app, real, plan, isPick, box, span, order, plans, open }: RowProps) {
  const day = app.usePlanDay(plan.key) ?? real;
  const { land, line, names, w, mobile } = box;
  const model = useMemo(() => arrange(land, day, { real, span }), [day, real, span, w, line]);
  // The street on top is the one that was here. What stays in the row is a second one, that begins in the same place.
  const ref = useTrack({
    ...{ model, view: "row", order, from: plan.key },
    id: isPick ? plan.key + " in its row" : plan.key,
  });
  const pending = plan.doing !== null;
  const says = plan.doing ?? cost(day, plan, plans);
  const works = !pending && !plan.failed && !plan.problems.length;
  const same = sameAs(plan, plans);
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
          {works && <small>{isPick ? <b>Our pick</b> : same > 0 ? agree(same) : askedIn(day, plan)}</small>}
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
