import {
  answersFirst,
  inside,
  letters,
  nameOf,
  type Day,
  doThis,
  openingOf,
  problems,
  wayIn,
} from "day-rules";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { once } from "../../../convex/same";
import { inShort, isSad, pitch, stands } from "../../../convex/talk/pitch";
import { arrange, bounds, type Span } from "../../land";
import { useTrack } from "../../land/Stage";
import { InCopy } from "../../live/day";
import type { DayApp, Plan } from "../../live/types";
import { Steer } from "./Asked";
import { Care } from "./Care";
import { rivalOf } from "./against";
import { Mugshot, Pitch } from "./Crew";
import { Tell } from "./Dock";
import { Ruler } from "./Ruler";
import { askedIn, canBeKept, checkFirst, fallsShort, meanwhile, planName, reasons } from "./captions";
import { rowBox, topBox, useSize } from "./measure";
import { useStill } from "./still";
import { Stuck } from "./Stuck";
import { differing, insteadOf, trade, type Trade } from "./trade";
import { Versus, type Speaker } from "./Versus";
import { Words, type Saying } from "./Words";
import { bestOf, count, doingWithout, headline, isCompared, madeBy, type Refusal } from "./words";

type Props = {
  app: DayApp;
  real: Day;
  plans: Plan[];
  /** who just said that they can't, in a sentence, and their key */
  without: Refusal | null;
  /** `isSure`: on to the messages */
  open(key: string, isSure?: boolean): void;
  back(): void;
  /** Our pick may tell its plan without being asked. `heard`: it has, or they pressed stop. */
  listens: boolean;
  heard(isWelcome: boolean): void;
  /** the planner they agree with, on a sample day. That one's plan stands on top then, and not our pick. */
  sided: string | undefined;
  side(key: string): void;
  /** who has argued before on this day, and who does so now */
  past: readonly string[];
  argue(keys: string[]): void;
  /** what you have just told all eight */
  said: string | undefined;
  help(says: string): Promise<boolean>;
  takeBack(wish: string): void;
  /** Nobody can do these today, so plan the day without them. */
  giveUp(things: string[]): void;
  /** Whoever they only meet today may do it, they say. */
  letHelp(thing: string, who: string): void;
  friendHelps(): void;
};
type Days = Record<string, Day>;

const SLOW_MS = 14_000;
/** Nobody should wonder whether anything still happens. */
function useSlow(isWaiting: boolean): boolean {
  const [isSlow, set] = useState(false);
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(() => set(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      set(false);
    };
  }, [isWaiting]);
  return isSlow;
}
type Had = { plan: Plan; day: Day; real: Day };

export function Eight(props: Props) {
  const { app, real, without, back, said, help, takeBack } = props;
  const plans = useMemo(
    () =>
      without?.isAll
        ? props.plans.map((plan) => ({ ...plan, doing: doingWithout(plan.doing, nameOf(real, without.who)) }))
        : props.plans,
    [props.plans, real, without],
  );
  const ready = plans.filter((p) => p.doing === null).length;
  const done = isCompared(plans);
  const isSlow = useSlow(!ready && !done);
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
  const ours = plans.find(({ key }) => key === now);
  // It counts at once, also while the last ones are still at work, and when this one goes back to work itself.
  const theirs = ours && plans.find((p) => p.key === props.sided && (p.doing !== null || isGood(p)));
  const first = theirs ?? ours;
  // Whoever came to the same day stands behind the one plan, so that every row is a choice of its own.
  const ways = done
    ? once(
        plans.toSorted((a, b) => +(b === first) - +(a === first) || (a.rank ?? 99) - (b.rank ?? 99)),
        ({ shape }) => shape,
      )
    : plans.map((plan) => ({ plan, same: [] as Plan[] }));
  const rows = ways.filter(({ plan }) => plan !== first);
  const { width, height } = useSize();
  const box = rowBox(width, height, rows.length);
  const { list, isAway, up } = useStill(!!first);
  /** On a phone the others are a line each. One of them can be open, and the last ones wait for a tap. */
  const [opened, unfold] = useState<string | null>(null);
  const [all, showAll] = useState(false);
  const span = useMemo(() => bounds([real]), [real]);
  // What the days have in common is no choice. So each row is held against our pick, and says and paints only the rest.
  const [days, learn] = useState<Days>({});
  const seen = useCallback(
    (key: string, day: Day) => learn((all) => (all[key] === day ? all : { ...all, [key]: day })),
    [],
  );
  // Whoever goes back to work comes out with another day. A row that was folded into another one would never tell us.
  const atWork = plans.filter(({ key, doing }) => doing !== null && days[key]).map(({ key }) => key);
  if (atWork.length) learn(Object.fromEntries(Object.entries(days).filter(([key]) => !atWork.includes(key))));
  const top = first && first.doing === null ? days[first.key] : undefined;
  // While they look again you keep seeing the day you had.
  const had = useRef<Had>(undefined);
  if (first && top) had.current = { plan: first, day: top, real };
  /** Does this plan do what its planner believes in? Nobody can say so before its day is there. */
  // On a typed day each of them only looks for a way that makes sense, and nobody has to act a part.
  const isTyped = !!real.friend;
  const isTrue = (plan: Plan) => isTyped || !days[plan.key] || stands(plan.key, real, days[plan.key]!, plan);
  // Somebody argues with our pick. Whoever you side with stays, even when our pick changes after that. On a day of your own
  // the pick is made once all eight are there.
  const rival =
    ours && !isTyped && (done || app.state!.sample)
      ? first !== ours
        ? first!.key
        : isTrue(ours)
          ? rivalOf(ours, plans, (plan) => isGood(plan) && isTrue(plan), props.past)
          : null
      : null;
  const speaker = (plan: Plan): Speaker => {
    const day = plan.doing === null && days[plan.key];
    return {
      ...{ plan, words: day ? pitch(plan.key, real, day, plan) : null },
      gist: day ? inShort(plan.key, real, day, plan) : null,
    };
  };
  const other = plans.find(({ key }) => key === rival);
  const { argue } = props,
    pair = ours && other ? [ours.key, other.key].join() : null;
  useEffect(() => {
    if (pair) argue(pair.split(","));
  }, [pair, argue]);
  /** What the one who talks above the card is telling you right now */
  const [told, point] = useState<Saying>(null);
  const used = new Set<string>();
  const trades = new Map<string, Trade>();
  for (const { plan } of rows) {
    const day = days[plan.key];
    if (first && top && day && isGood(plan)) trades.set(plan.key, trade(real, top, day, used));
  }
  /** On a typed day: the plan in one sentence of its planner. */
  const idea = (plan: Plan | undefined) =>
    plan && isTyped && isGood(plan) && days[plan.key] ? wayIn(real, days[plan.key]!)?.says : undefined;
  // Nobody can choose between two rows that say the same.
  const shown: typeof rows = [];
  let alike = ways.find(({ plan }) => plan === first)?.same.slice() ?? [];
  for (const way of rows) {
    const mine = trades.get(way.plan.key),
      its = idea(way.plan);
    // Whoever chose the best one has read them all, and put those that say the same behind one sentence. The plumber at five is
    // another way than the neighbour at two, although nothing has to give for either.
    const isHere = !!its && !!idea(first);
    if (isHere ? its === idea(first) : mine?.isSame) {
      alike.push(way.plan, ...way.same);
      continue;
    }
    const like =
      mine && shown.find(({ plan }) => (isHere ? its === idea(plan) : isLike(mine, trades.get(plan.key))));
    if (like) like.same = [...like.same, way.plan, ...way.same];
    else shown.push({ ...way });
  }
  // They all came to about the same day. Then the one that differs most is the other choice, and with none there is none.
  if (done && first && !shown.length) {
    const [next] = alike
      .filter(isGood)
      .map((plan) => ({ plan, new: newIn(plan, first) }))
      .filter((one) => one.new.length)
      .sort((a, b) => b.new.length - a.new.length);
    if (next) {
      alike = alike.filter((plan) => plan !== next.plan);
      shown.push({ plan: next.plan, same: [] });
      const [gives, gets = null] = next.new;
      trades.set(next.plan.key, { gives: gives!, gets, isSame: false, mark: next.plan.key });
    }
  }
  // Whoever could not keep their word says so, and steps back behind those who could.
  if (done) shown.sort((a, b) => +!isTrue(a.plan) - +!isTrue(b.plan));
  // Eight times no is no help. One of them says what is in the way, and one row shows that the rest is in order.
  const opening = useMemo(() => (done && !first ? openingOf(real) : null), [done, first, real]);
  /** Whatever is still wrong with it is what stands above already. */
  const isRest = (plan: Plan) => {
    const day = days[plan.key];
    const { things } = opening!;
    if (!day) return plan.problems.length <= things.length;
    return problems(day, real).every((one) => one.things.some((key) => things.includes(key)));
  };
  if (opening) {
    const rest = plans.filter((plan) => !plan.failed && isRest(plan));
    const [least] = rest.toSorted((a, b) => a.problems.length - b.problems.length);
    shown.splice(0, shown.length, ...(least ? [{ plan: least, same: [] }] : []));
  }
  // What did not work out is no choice, when there is one that did.
  if (isTyped && done && first) shown.splice(0, shown.length, ...shown.filter(({ plan }) => isGood(plan)));
  const FEW = 3,
    isShort = box.mobile && !!first && !all && shown.length > FEW;
  const kept = shown.filter(({ plan }) => isGood(plan) && isTrue(plan)).length;
  const works = (first ? 1 : 0) + shown.filter(({ plan }) => isGood(plan)).length,
    broke = shown.length - kept,
    // It saves the day all the same. Only what its planner believes in did not quite work out.
    bent = works - (first ? 1 : 0) - kept;
  // Whoever drags a building has a plan of their own. It counts, and not as one of the eight's.
  const byYou = !isTyped
    ? 0
    : [...(first ? [first] : []), ...shown.map(({ plan }) => plan)].filter(
        (plan) => isGood(plan) && plan.by !== "rules" && days[plan.key] && isYours(real, days[plan.key]!),
      ).length;
  const never = new Set(
    plans.flatMap(({ unkept }) => unkept.filter((one) => !canBeKept(one)).map(({ wish }) => wish)),
  );
  // A plan that does it stands right below. Then nobody says that no plan can.
  const lost = (real.wishes ?? []).filter(
    ({ key }) => never.has(key) && (!first || first.unkept.some(({ wish }) => wish === key)),
  );
  /** Whether a plan is true to its name shows in its day. Nobody counts before the last one is there. */
  const isCounted = shown.every(({ plan }) => !isGood(plan) || days[plan.key]);
  const mine = app.state!.mine;
  const isAgain = !!first && first.doing !== null;
  const actions = (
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
  );
  return (
    <main className="comparison">
      <div className="compare-head">
        <div aria-live="polite">
          <h1>
            {without && <span>{without.says} </span>}
            {!done && !early
              ? isFull
                ? "Making all eight different"
                : isAgain && !ready
                  ? "All eight are looking again"
                  : ready
                    ? `${ready} of ${plans.length} ready`
                    : `${count(plans.length)} planners are on it`
              : first
                ? lost.length
                  ? "This is as close as it gets."
                  : without
                    ? "Do this instead."
                    : top && !isMostlyThere(real, top)
                      ? "This much can be saved."
                      : isTyped && top && wayIn(real, top)?.open
                        ? // The clock still finds something in the best of them, and that is written under it.
                          fallsShort(real, top)
                          ? "This is as close as it gets."
                          : "This gets you through the day."
                        : headline(first, isTyped)
                : opening
                  ? `${count(opening.things.length)} ${opening.things.length > 1 ? "things are" : "thing is"} in the way.`
                  : "Still a conflict"}
          </h1>
          <p>
            {early
              ? others(plans.length - ready)
              : opening
                ? `Eight AI planners looked for a way around ${opening.things.length > 1 ? "them" : "it"}`
                : done && works > 1 && isCounted
                  ? `${whoPlanned(plans).replace(/,$/, "")}, ${count(works - byYou).toLowerCase()} ${works === plans.length ? "ways out" : works - byYou === 1 ? "plan" : "different plans"}${byYou ? ` and ${count(byYou).toLowerCase()} that you changed` : ""}${bent ? `. ${count(bent)} had to bend ${bent > 1 ? "their" : "its"} own rule` : ""}`
                  : done
                    ? whoPlanned(plans).replace(/,$/, "")
                    : isSlow
                      ? "This takes longer than usual. If a planner gets stuck, plain rules finish its plan"
                      : "Each one in a copy of your day. Nothing changes yet"}
            .
          </p>
        </div>
        {!box.mobile && actions}
      </div>
      {!!lost.length && (
        <div className="cannot" role="status">
          {lost.map(({ key, says }) => (
            <p key={key}>
              <span>No plan can do this: {says}</span>
              {mine && (
                <button type="button" className="secondary" onClick={() => takeBack(key)}>
                  Drop it
                </button>
              )}
            </p>
          ))}
        </div>
      )}
      {opening ? (
        <Stuck
          {...{ app, opening, help }}
          day={real}
          without={props.giveUp}
          letHelp={props.letHelp}
          friendHelps={props.friendHelps}
        />
      ) : (
        done &&
        !first &&
        mine && <Tell app={app} tell={help} act="Try again" label="Who could help?" hint="Who could help?" />
      )}
      {ours && other && !isSad(real) && (
        <Versus
          key={ours.key + other.key}
          app={app}
          pair={[speaker(ours), speaker(other)]}
          sided={theirs?.key}
          side={props.side}
          begins={props.listens}
          heard={props.heard}
          tells={point}
        />
      )}
      {first && (
        <InCopy plan={first} key={first.key}>
          <Best
            {...props}
            plan={first}
            span={span}
            seen={seen}
            same={alike}
            all={plans.length}
            had={had.current}
            argued={!!other && !isSad(real)}
            told={told}
          />
        </InCopy>
      )}
      <Steer
        app={app}
        takeBack={takeBack}
        tell={done && first ? help : undefined}
        said={done ? undefined : said}
      />
      {!!shown.length && (
        <section aria-label="Plans" className={"rows" + (top ? " next" : "")} {...list}>
          {top && (
            <div className="rows-head">
              <h2>{done && !broke ? otherWays(shown.length) : "The others"}</h2>
              {!box.mobile && (
                <p>Colour shows what is different from {theirs ? "the plan above" : "our pick"}.</p>
              )}
            </div>
          )}
          {!box.mobile && (
            <div className="times" style={{ marginLeft: box.names }}>
              <Ruler span={span} land={box.land} table />
            </div>
          )}
          {shown.map(({ plan, same }, i) => (
            <InCopy plan={plan} key={plan.key}>
              <Row
                {...props}
                {...{ plan, same, box, span, seen, top }}
                trade={trades.get(plan.key)}
                isBack={!isTrue(plan)}
                isRest={!!opening}
                isOver={done}
                order={i}
                isLeftOut={isShort && i >= FEW}
                isOpen={opened === plan.key}
                toggle={() => unfold(opened === plan.key ? null : plan.key)}
              />
            </InCopy>
          ))}
          {isShort && (
            <button type="button" className="quiet more" onClick={() => showAll(true)}>
              {count(shown.length - FEW)} more
            </button>
          )}
        </section>
      )}
      {isAway && (
        <button type="button" className="go up" onClick={up}>
          See {theirs ? "your" : "our"} pick
        </button>
      )}
      {box.mobile && actions}
    </main>
  );
}

/** At least half of what they wanted to do today still happens, and they do it themselves. */
function isMostlyThere(real: Day, day: Day): boolean {
  const all = real.things.filter((t) => t.state === "on" && !t.light);
  const there = all.filter(({ key, doer }) =>
    day.things.some((t) => t.key === key && t.state === "on" && t.doer === doer),
  );
  return there.length * 2 >= all.length;
}
/** What this plan does and the other one does not, in sentences without the stop. */
function newIn(plan: Plan, other: Plan): string[] {
  const there = new Set(other.changes.map(({ says }) => says));
  return plan.changes.filter(({ says }) => !there.has(says)).map(({ says }) => says.replace(/\.$/, ""));
}
const isLike = (a: Trade, b: Trade | undefined) => a.mark === b?.mark;
const isGood = ({ doing, failed, problems }: Plan) => doing === null && !failed && !problems.length;
const otherWays = (n: number) =>
  n === 1 ? "Or this other way" : `Or one of these ${count(n).toLowerCase()}`;

const others = (busy: number) =>
  busy > 0
    ? `${count(busy)} ${busy === 1 ? "planner is" : "planners are"} trying another way`
    : "Looking at all eight once more";

function whoPlanned(plans: Plan[]): string {
  if (plans.some((p) => p.earlier))
    return plans.every((p) => p.earlier)
      ? "Eight recorded AI runs"
      : "Eight planners, some recorded AI runs,";
  // One of them by rules, and "eight AI planners" would not be true.
  return plans.some((p) => p.by === "rules") ? "Eight planners" : "Eight AI planners";
}

/** Something in it is not as its planner said, so somebody has moved it by hand. */
const isYours = (real: Day, day: Day) =>
  !wayIn(real, day) &&
  day.things.some((one) => {
    const was = real.things.find(({ key }) => key === one.key);
    return !was || was.start !== one.start || was.doer !== one.doer || was.state !== one.state;
  });

const agree = (same: Plan[], all?: number) =>
  same.length + 1 === all
    ? "All eight agree"
    : same.length
      ? `${count(same.length + 1)} of the eight agree on this`
      : null;

type OneProps = Props & { plan: Plan; same: Plan[]; span: Span; seen(key: string, day: Day): void };

/** Everybody needs to know what this day looks like, to say how the others differ. */
function useSeen({ app, plan, seen }: OneProps): Day | undefined {
  const there = app.usePlanDay(plan.key);
  const isReady = plan.doing === null;
  useLayoutEffect(() => {
    if (there && isReady) seen(plan.key, there);
  }, [there, isReady, plan.key, seen]);
  return there;
}

/** The one we would keep, with the reasons next to it. One tap from here to the messages. */
type BestProps = OneProps & {
  had: Had | undefined;
  /** how many planners there are */
  all: number;
  /** its planner stands above the card, next to one who disagrees */
  argued: boolean;
  told: Saying;
};
function Best(props: BestProps) {
  const { app, real, plan: fresh, span, open, same, without, had, argued } = props;
  const live = useSeen(props);
  // Its day comes a moment after its plan. Until then it says nothing about it, and nobody can keep it.
  const pending = fresh.doing !== null || !live;
  // While it works you see the copy it works on, as in the rows. What it said before is no longer so.
  const { plan, day, real: then } = pending && had && !live ? had : { plan: fresh, day: live ?? real, real };
  const isHere = !!live || !!had;
  const name = isHere && !pending ? planName(then, day, plan) : plan.name;
  const { width } = useSize();
  const box = topBox(width);
  const { land, w, line } = box;
  const model = useMemo(() => arrange(land, day, { real: then, span }), [day, then, span, w]);
  const ref = useTrack({ model, id: plan.key, view: "row" });
  const missed = plan.unkept.find(canBeKept);
  const leaves = fallsShort(then, day) && wayIn(then, day)?.open;
  /** All eight came to it, so it is no longer one of eight ideas. It is what you do. */
  const isOnlyWay = same.length + 1 === props.all;
  const only = isOnlyWay && isHere && !pending ? doThis(then, day) : null;
  const swap = without && !pending ? insteadOf(then, day, without.who) : null;
  const because = swap ?? only;
  /** On a sample day the best part comes after the button: they may say no. */
  const next = app.state!.sample && answersFirst(day, letters(then, day))?.to;
  const asks = day.people.find(({ key }) => key === next);
  /** What its planner is telling you right now */
  const [own, point] = useState<Saying>(null);
  /** No cheerful face next to a grave. */
  const sad = isSad(then);
  const told = argued ? props.told : own;
  const words = useMemo(
    () => (isHere && !pending ? pitch(plan.key, then, day, plan) : null),
    [isHere, pending, plan, then, day],
  );
  const [isLong, unfold] = useState(false);
  const lines = isHere && !pending ? reasons(then, day, plan, isLong || !box.mobile, words ?? "") : [];
  return (
    <article
      className={
        "best" +
        (pending ? " working" : "") +
        (day !== live ? " before" : "") +
        (argued || sad ? " argued" : "")
      }
      data-plan={plan.key}
    >
      {!argued && !sad && (
        <Pitch
          key={plan.key}
          app={app}
          plan={plan}
          words={words}
          begins={props.listens && !pending}
          heard={props.heard}
          tells={point}
        />
      )}
      <div className="why">
        <small>
          {argued && <Mugshot of={plan.key} />}
          <b>{name}</b>
        </small>
        <h2 className="own">
          {/* What it says first is shorter or longer than this. Nothing below may move for that. */}
          <span className={told && told.says !== words ? "hold" : ""}>
            {pending ? (
              "Finding a new way"
            ) : (
              <Words says={words ?? name} lasts={told && told.says === words ? told.lasts : null} />
            )}
          </span>
          {told && told.says !== words && (
            <span>
              <Words {...told} />
            </span>
          )}
        </h2>
        {pending ? (
          <p role="status">{fresh.doing}</p>
        ) : (
          because && !words?.includes(because) && <p className="because">{because}.</p>
        )}
        <dl>
          {lines.map(({ label, says, more }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                {says}
                {!!more && (
                  <>
                    {" "}
                    <button type="button" className="unfold" onClick={() => unfold(true)}>
                      and {more} more
                    </button>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {missed && !pending && <p className="warning">{missed.says}</p>}
        {leaves && !pending && <p className="warning">{leaves}</p>}
        {!!plan.unsolved.length && !pending && (
          <p className="warning">You still have to solve this: {plan.unsolved.join(", ")}.</p>
        )}
        {same.length > 0 && !pending && <small>{agree(same, props.all)}</small>}
      </div>
      <div className="take">
        {app.state!.mine && (
          <button className="go" disabled={pending} onClick={() => open(plan.key, true)}>
            Keep this plan
          </button>
        )}
        <button className="secondary" disabled={pending} onClick={() => open(plan.key)}>
          {app.state!.mine ? "Change it first" : "Look inside"}
        </button>
        {app.state!.mine && (
          <small>Nobody is told yet.{asks && !pending && ` Next you answer for ${inside(asks.name)}.`}</small>
        )}
      </div>
      <div className="mini" ref={ref} style={{ width: w, height: line }}>
        <Care row model={model} names={!box.mobile} />
      </div>
      <div className="times">
        <Ruler span={span} land={land} table />
      </div>
      <span className="unseen">{madeBy(plan)}</span>
    </article>
  );
}

type RowProps = OneProps & {
  box: ReturnType<typeof rowBox>;
  order: number;
  /** the day of our pick, once there is one */
  top: Day | undefined;
  trade: Trade | undefined;
  /** it could not do what it believes in */
  isBack: boolean;
  /** what is wrong with it stands above already, and all the rest of it works */
  isRest: boolean;
  /** all eight are what they will be. Before that nobody has failed */
  isOver: boolean;
  isLeftOut: boolean;
  isOpen: boolean;
  toggle(): void;
};
/** One way out that is not our pick: what it costs you, in one line, and what you get for it. */
function Row(props: RowProps) {
  const { real, plan, same, box, span, order, open, top, trade } = props;
  const there = useSeen(props),
    day = there ?? real;
  const { land, line, names, w, mobile } = box;
  const pending = plan.doing !== null,
    name = there && !pending ? planName(real, there, plan) : plan.name;
  const model = useMemo(
    () =>
      arrange(land, day, { real, span, ...(top && !pending ? { changed: differing(real, top, day) } : {}) }),
    [day, real, span, w, line, top, pending],
  );
  const ref = useTrack({ model, view: "row", order, id: plan.key });
  const wrong =
    !props.isRest && (plan.failed || plan.problems.length) ? (plan.problems[0] ?? "No repair found") : null;
  const missed = plan.unkept.find(canBeKept)?.says;
  // What makes this plan its own. Whom it asks may be the same for all eight.
  const mark = useMemo(
    () => (there && !pending ? inShort(plan.key, real, there, plan) : null),
    [there, pending, plan, real],
  );
  const isBack = props.isBack && props.isOver && !pending && !wrong && !props.isRest;
  const gives = props.isRest
    ? "The rest of your day works"
    : isBack
      ? name
      : // On a typed day the plan has a sentence of its own, and it is better than one made from titles. Before our pick is
        // there no plan can be held against it, and then what it does says more than its name, which stands above.
        (real.friend && mark) || (trade?.gives ?? mark ?? name);
  const check = there && !pending && !wrong ? (checkFirst(real, there) ?? meanwhile(real, there)) : null;
  const own = props.isBack && !isBack ? askedIn(real, day, plan) : mark === gives ? name : mark;
  const asked = there && !pending && !wrong && real.friend ? askedIn(real, there, plan) : null;
  const look = (pending ? " working" : "") + (isBack ? " back" : "");
  if (mobile) {
    return (
      <article
        data-planner={plan.earlier ? "recorded" : plan.by}
        data-plan={plan.key}
        className={"plan-row line" + look}
        hidden={props.isLeftOut}
      >
        <button
          type="button"
          className="opener"
          disabled={pending || plan.failed}
          aria-expanded={props.isOpen}
          onClick={props.toggle}
        >
          <Mugshot of={plan.key} />
          <span>
            <strong className={wrong ? "warning" : ""}>{pending ? name : (wrong ?? gives)}</strong>
            <small>{pending ? plan.doing : wrong ? name : (missed ?? own)}</small>
          </span>
          {!pending && (
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5 7.500l5 5 5-5" />
            </svg>
          )}
        </button>
        {props.isOpen && !pending && (
          <div className="opened">
            {!wrong && (
              <p>
                {[
                  isBack && trade?.gives,
                  !real.friend && trade?.gets,
                  // On a day of your own nobody keeps a plan without knowing who has to say yes.
                  ...(real.friend
                    ? [askedIn(real, day, plan), agree(same)]
                    : [agree(same) ?? askedIn(real, day, plan)]),
                ]
                  .filter(Boolean)
                  .join(". ")}
                .
              </p>
            )}
            {/* A map alone does not say what you would do. */}
            {!wrong && real.friend && (
              <ul className="does">
                {plan.changes.map(({ says }) => (
                  <li key={says}>{says}</li>
                ))}
              </ul>
            )}
            {check && <p>{check}</p>}
            <div className="mini" ref={ref} style={{ width: w, height: line }}>
              <Care row model={model} than={top} />
            </div>
            <div className="acts">
              {props.app.state!.mine && !wrong && !props.isRest && (
                <button type="button" className="go" onClick={() => open(plan.key, true)}>
                  Keep this plan
                </button>
              )}
              <button type="button" className="secondary" onClick={() => open(plan.key)}>
                {props.app.state!.mine && !wrong && !props.isRest ? "Change it first" : "Look inside"}
              </button>
            </div>
            <span className="unseen">{madeBy(plan)}</span>
          </div>
        )}
      </article>
    );
  }
  return (
    <article
      data-planner={plan.earlier ? "recorded" : plan.by}
      data-plan={plan.key}
      className={"plan-row" + look}
      style={{ minHeight: line }}
    >
      <button
        disabled={pending || plan.failed}
        style={{ minHeight: line }}
        onClick={() => open(plan.key)}
        title={madeBy(plan)}
      >
        <span className="row-name" style={{ width: names }}>
          <Mugshot of={plan.key} />
          <small>{name}</small>
          {pending ? (
            <span>{plan.doing}</span>
          ) : (
            <>
              {!isBack && <strong className={wrong ? "warning" : ""}>{wrong ?? gives}</strong>}
              {missed && !wrong ? (
                <span className="warning">{missed}</span>
              ) : (
                !wrong && own !== name && <span>{own}</span>
              )}
              {asked && <span>{asked}</span>}
              {check && <span className="check">{check}</span>}
              {!wrong && same.length > 0 && <small>{agree(same)}</small>}
            </>
          )}
          <span className="unseen">
            {!pending && [madeBy(plan), ...plan.changes.map((c) => c.says)].join(" ")}
          </span>
        </span>
      </button>
      <div className="mini" ref={ref} style={{ left: names, width: w, height: line }}>
        <Care row model={model} than={pending ? undefined : top} />
      </div>
    </article>
  );
}
