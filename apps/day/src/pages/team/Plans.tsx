import type { FunctionReturnType } from "convex/server";
import { clock, type Person, type TeamWay } from "day-rules";
import type { api } from "../../../convex/_generated/api";
import { Cap, someone } from "./caps";
import type { Guest } from "./here";

export type Desk = FunctionReturnType<typeof api.team.plans.desk>;
export type Round = NonNullable<Desk["round"]>;
export type Plan = Round["plans"][number];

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

type Props = {
  plans: Plan[];
  people: Person[];
  open: TeamWay | null;
  others: Guest[];
  choose(way: TeamWay): void;
};

export function Plans({ plans, people, open, others, choose }: Props) {
  // One scale for all eight, so that a tall bar means the same everywhere.
  const top = Math.max(60, ...plans.flatMap(({ outcome }) => outcome?.loads.map(({ busy }) => busy) ?? []));
  const nameOf = (who: string) => people.find(({ key }) => key === who)?.name ?? "";
  return (
    <ol className="plans" aria-label="Eight plans">
      {plans.map((plan) => {
        const { way, name, says, state, outcome } = plan;
        const heavy = most(plan),
          isOpen = open === way;
        const looking = others.filter(({ looksAt }) => looksAt === way);
        return (
          <li key={way} className={(isOpen ? "open " : "") + state}>
            <button
              type="button"
              aria-expanded={isOpen}
              disabled={state !== "done"}
              onClick={() => choose(way)}
            >
              <span className="plan-name">
                <b>{name}</b>
                <small>
                  {state === "failed"
                    ? "Found no way out"
                    : state === "working"
                      ? "Working on it"
                      : heavy
                        ? `${nameOf(heavy.who)} takes the most, ${long(heavy.extra)}`
                        : "Nobody takes anything on"}
                </small>
              </span>
              {looking.map(({ id, cap }) => (
                <Cap key={id} cap={cap} says={`${someone(cap)} looks at this`} />
              ))}
              <span className="loads" aria-hidden="true">
                {(outcome?.loads ?? people.map(({ key }) => ({ who: key, busy: 0, extra: 0 }))).map(
                  ({ who, busy, extra }) => (
                    <i key={who} className={heavy?.who === who ? "most" : ""}>
                      <u style={{ height: `${((busy - extra) * 100) / top}%` }} />
                      <s style={{ height: `${(extra * 100) / top}%` }} />
                    </i>
                  ),
                )}
              </span>
            </button>
            {isOpen && outcome && (
              <div className="plan-more">
                <p>{outcome.untrue ?? says}</p>
                <ul>
                  {outcome.changes.map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                  {outcome.loads
                    .filter(({ later, endsAt }) => later > 0 && endsAt !== null)
                    .map(({ who, endsAt }) => (
                      <li key={who}>
                        {nameOf(who)} is done at {clock(endsAt!)}, later than before.
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
