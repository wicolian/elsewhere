import type { FunctionReturnType } from "convex/server";
import { useEffect, useRef } from "react";
import { clock, type Person, type TeamWay } from "day-rules";
import type { api } from "../../../convex/_generated/api";
import { Mugshot } from "../day/Crew";
import { Face } from "./Asks";
import { Cap, someone } from "./caps";
import type { Guest } from "./here";
import { inWords } from "./numbers";

export type Desk = FunctionReturnType<typeof api.team.plans.desk>;
export type Round = NonNullable<Desk["round"]>;
export type Plan = Round["plans"][number];
type Outcome = NonNullable<Plan["outcome"]>;

/** The same eight planners think for a team. Each takes the way that is most like them. */
const PLANNER: Record<TeamWay, string> = {
  even: "people",
  few: "quiet",
  one: "ask",
  clock: "big",
  home: "evening",
  breath: "room",
  keep: "keep",
  own: "home",
};

/** "2 h 30", "45 min". */
export const long = (minutes: number) => {
  const h = Math.floor(minutes / 60),
    m = minutes % 60;
  return h ? `${h} h${m ? ` ${m}` : ""}` : `${m} min`;
};

/** Who gets the most on top, which is what a team argues about. */
export function most({ outcome }: Plan) {
  const [first] = [...(outcome?.loads ?? [])].sort((a, b) => b.extra - a.extra);
  return first?.extra ? first : null;
}

/** One line of the list: a plan, and the others that cost the same. */
export type Way = { plan: Plan; outcome: Outcome; same: Plan[] };

const priceOf = ({ cost, changes }: Outcome) => cost?.says ?? changes[0] ?? "Nothing changes";
const daysOf = ({ changes }: Outcome) => changes.toSorted().join(" ");
/** Things that don't happen weigh more than things that move, and those more than one more question. */
const byPrice = (a: Outcome, b: Outcome) =>
  (a.cost?.gone ?? 0) - (b.cost?.gone ?? 0) ||
  (a.cost?.moved ?? 0) - (b.cost?.moved ?? 0) ||
  asked(a) - asked(b) ||
  heaviest(a) - heaviest(b);
const asked = ({ asks }: Outcome) => asks.filter((one) => one.asks).length;
const heaviest = ({ loads }: Outcome) => Math.max(0, ...loads.map(({ extra }) => extra));

/** The plans worth reading: the cheapest first, equal ones once, and last those that are not what they set out to be. */
export function waysOut(plans: Plan[]): Way[] {
  const ways: Way[] = [];
  const done = plans.flatMap((plan) =>
    plan.state === "done" && plan.outcome ? [{ plan, outcome: plan.outcome }] : [],
  );
  done.sort(
    (a, b) => Number(!!a.outcome.untrue) - Number(!!b.outcome.untrue) || byPrice(a.outcome, b.outcome),
  );
  for (const { plan, outcome } of done) {
    // The very same day is one row, also when one of the two had set out to be something else.
    const like = ways.find(
      (one) =>
        daysOf(one.outcome) === daysOf(outcome) ||
        (priceOf(one.outcome) === priceOf(outcome) && !one.outcome.untrue === !outcome.untrue),
    );
    if (like) like.same.push(plan);
    else ways.push({ plan, outcome, same: [] });
  }
  return ways;
}

type Props = {
  ways: Way[];
  people: Person[];
  open: TeamWay | null;
  /** What we would do. */
  pick: TeamWay | null;
  others: Guest[];
  choose(way: TeamWay): void;
};

export function Plans({ ways, people, open, pick, others, choose }: Props) {
  // The plan above closes when you open another, so what you tapped would slip away under the town.
  const tapped = useRef<HTMLElement | null>(null);
  useEffect(() => {
    tapped.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const personOf = (who: string) => people.find(({ key }) => key === who);
  return (
    <ol className="plans" aria-label="Ways out">
      {ways.map(({ plan, outcome, same }) => {
        const { way, name } = plan,
          isOpen = open === way;
        const all = [way, ...same.map((one) => one.way)];
        const looking = others.filter(({ looksAt }) => looksAt && all.includes(looksAt));
        return (
          <li key={way} className={isOpen ? "open" : ""}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={({ currentTarget }) => {
                tapped.current = currentTarget.closest("li");
                choose(way);
              }}
            >
              <Mugshot of={PLANNER[way]} />
              <span className="plan-name">
                {/* A plan that could not be what it set out to be says so first. */}
                <b>{outcome.untrue ? name : priceOf(outcome)}</b>
                <small>
                  {way === pick && <em>Our pick</em>}
                  {outcome.untrue ?? name}
                  {!outcome.untrue && same.length > 0 && `. ${inWords(all.length)} ways lead here.`}
                </small>
              </span>
              {looking.map(({ id, cap }) => (
                <Cap key={id} cap={cap} says={`${someone(cap)} looks at this`} />
              ))}
              <span className="takers" aria-hidden="true">
                {outcome.cost?.takers.map((who) => (
                  <Face key={who} person={personOf(who)} />
                ))}
              </span>
            </button>
            {isOpen && (
              <ul className="plan-more">
                {outcome.changes.map((change) => (
                  <li key={change}>{change}</li>
                ))}
                {outcome.loads
                  .filter(({ later, endsAt }) => later > 0 && endsAt !== null)
                  .map(({ who, endsAt }) => (
                    <li key={who}>
                      {personOf(who)?.name} is done at {clock(endsAt!)}, later than before.
                    </li>
                  ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const changesOf = (n: number) => `${n} ${n === 1 ? "change" : "changes"}`;
const isReady = ({ state }: Plan) => state !== "working";
/** The running count: every change in one of the copies, as it is made. */
export function soFar(plans: Plan[]): string {
  const tried = plans.reduce((sum, { outcome }) => sum + (outcome?.changes.length ?? 0), 0);
  return tried
    ? `${changesOf(tried)} tried so far, ${plans.filter(isReady).length} of ${plans.length} plans ready.`
    : `${inWords(plans.length)} planners look at the day.`;
}

/** While they think: what is in each of the eight copies by now, and which of them are done. */
export function Thinking({ plans }: { plans: Plan[] }) {
  return (
    <>
      <ul className="thinking" aria-label="Eight plans at work">
        {plans.map((plan) => (
          <li key={plan.way} className={plan.state}>
            <Mugshot of={PLANNER[plan.way]} />
            <span>
              {plan.name}
              <small>{stageOf(plan)}</small>
            </span>
          </li>
        ))}
      </ul>
      <p className="unseen" role="status">
        {plans.filter(isReady).length} of {plans.length} plans ready
      </p>
    </>
  );
}
function stageOf({ state, outcome }: Plan): string {
  if (state === "failed") return "Found no way";
  const made = outcome?.changes.length ?? 0;
  if (!made) return state === "done" ? "Ready" : "Thinking";
  return state === "done" ? `Ready, ${changesOf(made)}` : changesOf(made);
}
