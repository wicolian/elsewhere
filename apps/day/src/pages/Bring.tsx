import { useEffect, useRef, useState } from "react";
import { Link, Redirect, useLocation, useSearch } from "wouter";
import { connecting, useBring, useService, type Brought } from "../live/calendar";
import { sentence } from "../live/problem";
import { useTitle } from "../site/title";
import { Header } from "../ui/Header";
import { midnightOf } from "../ui/when";
import { Moment } from "./Connect";
import type { Arrival } from "./DayRoute";

/** `/calendar?for=tomorrow` reads that day out of your calendar and goes on to the town it makes. */
export function Bring() {
  useTitle("Your calendar");
  const when = new URLSearchParams(useSearch()).get("for") === "tomorrow" ? "tomorrow" : "today";
  const { connected } = useService("calendar");
  const bring = useBring();
  const [, go] = useLocation();
  const [problem, setProblem] = useState<string | null>(null);

  const [tries, setTries] = useState(1);
  const tried = useRef(0);
  useEffect(() => {
    if (!connected || tried.current === tries) return;
    tried.current = tries;
    bring({ midnight: midnightOf(when === "tomorrow" ? 1 : 0) })
      .then(({ day, left, offers }) =>
        go(`/day/${day}`, {
          replace: true,
          state: { brought: { left, offers } satisfies Brought } satisfies Arrival,
        }),
      )
      .catch((error: unknown) => setProblem(sentence(error)));
  }, [connected, tries, bring, go, when]);

  if (connected === false) return <Redirect to={connecting("calendar", `/calendar?for=${when}`)} replace />;
  if (!problem) return <Moment says="Reading your calendar" />;
  return (
    <div className="page account">
      <Header />
      <main className="plain">
        <h1>Your calendar did not come along.</h1>
        <p>{problem}</p>
        <button
          type="button"
          className="go"
          onClick={() => {
            setProblem(null);
            setTries(tries + 1);
          }}
        >
          Try again
        </button>
        <p>
          Or <Link href="/new">type your day</Link>. It takes a sentence or two.
        </p>
      </main>
    </div>
  );
}
