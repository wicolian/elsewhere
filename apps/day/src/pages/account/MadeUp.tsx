import { clock, problems, type Day } from "day-rules";
import { useMutation, useQuery } from "convex/react";
import { useQuery as useQueryHere, World } from "convex-elsewhere/react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { sentence } from "../../live/problem";
import { visitor } from "../../live/visitor";
import { EIGHT } from "../day/see";
import { bestOf, count, isCompared } from "../day/words";
import type { Plan } from "../../live/types";
import { plansFrom } from "../../live/fromServer";
import { Invitation, Moment } from "./Invitation";

/** Long enough to read the calendar once before something moves in it. */
const CALM_MS = 2_600;
/** The rules are quick. Too quick to see what broke, if it mended at once. */
const BROKEN_MS = 2_000;

/** A calendar nobody owns: a meeting moves in it, and you watch what that does. For whoever does not want to connect one yet. */
export function MadeUp({ back }: { back(): void }) {
  const start = useMutation(api.google.pretend.start);
  const move = useMutation(api.google.pretend.move);
  const [day, setDay] = useState<Id<"days"> | null>(null);
  const [healed, setHealed] = useState<Day | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const mine = day ? { day, visitor: visitor() } : "skip";
  const seen = useQuery(api.days.view, mine);
  const ask = useQuery(api.ask.current, mine);
  const work = useQuery(api.ask.view, ask ? { ask, visitor: visitor() } : "skip");

  useEffect(() => {
    let isOver = false;
    start({ visitor: visitor() }).then(
      (made) => !isOver && setDay(made),
      (error: unknown) => !isOver && setProblem(sentence(error)),
    );
    return () => void (isOver = true);
  }, [start]);
  const isThere = !!seen;
  useEffect(() => {
    if (!day || !isThere) return;
    const wait = setTimeout(
      () => move({ day, visitor: visitor() }).catch((error: unknown) => setProblem(sentence(error))),
      CALM_MS,
    );
    return () => clearTimeout(wait);
  }, [day, isThere, move]);

  if (problem)
    return (
      <Invitation title="Not right now">
        <p role="alert">{problem}</p>
        <button type="button" className="go" onClick={back}>
          Go back
        </button>
      </Invitation>
    );
  if (!day || !seen) return <Moment says="Making up a calendar" />;

  const plans = work?.agents.length ? plansFrom(work) : null;
  const best = plans && isCompared(plans) ? bestOf(plans) : undefined;
  const fixes = plans && best ? fixesIn(plans) : 0;
  // The street is one and the same all the way through, so that you see it break and mend.
  const look = (best && healed) ?? seen.day,
    red = new Set(problems(look).flatMap(({ things }) => things));
  const says = seen.day.wrong ?? "A made-up calendar";
  return (
    <Invitation title={best && healed ? "And it heals." : says} day={look}>
      {best?.world && (
        <World id={best.world}>
          <Healed day={day} tell={setHealed} />
        </World>
      )}
      <ul className="made-up">
        {[...look.things]
          .sort((a, b) => a.start - b.start)
          .map(({ key, title, start: at }) => (
            <li key={key} className={red.has(key) ? "red" : ""}>
              <time>{clock(at)}</time> {title}
            </li>
          ))}
      </ul>
      <p role="status">
        {best && healed
          ? best.changes.map(({ says }) => says).join(" ")
          : seen.day.wrong
            ? "Eight planners are on it."
            : "Watch what happens when a meeting moves."}
      </p>
      {healed && fixes > 0 && (
        <Link className="go" href={`/day/${day}?see=${EIGHT}`}>
          {fixes === 1 ? "See the fix" : `See all ${count(fixes).toLowerCase()} fixes`}
        </Link>
      )}
      <button type="button" className="quiet" onClick={back}>
        Use my own calendar
      </button>
    </Invitation>
  );
}

/** Reads the day as the best plan has it, in the copy that plan was made in. */
function Healed({ day, tell }: { day: Id<"days">; tell(day: Day): void }) {
  const healed = useQueryHere(api.days.view, { day, visitor: visitor() })?.day;
  useEffect(() => {
    if (!healed) return;
    const wait = setTimeout(() => tell(healed), BROKEN_MS);
    return () => clearTimeout(wait);
  }, [healed, tell]);
  return null;
}

/** Two planners that came to the very same day found one fix. */
function fixesIn(plans: Plan[]): number {
  const working = plans.filter(({ failed, problems }) => !failed && !problems.length);
  return new Set(working.map(({ key, shape }) => shape ?? key)).size;
}
