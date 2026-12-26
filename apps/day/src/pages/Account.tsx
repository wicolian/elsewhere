import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { Link, Redirect, useSearch } from "wouter";
import { api } from "../../convex/_generated/api";
import { Strip } from "../land";
import { blank } from "../live/understand";
import { server, useAccount, within } from "../live/account";
import { useTitle } from "../site/title";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";
import { dateOf, midnightOf } from "../ui/when";
import { Ahead } from "./account/Ahead";
import { Invitation, Moment } from "./account/Invitation";
import { Leaving } from "./account/Leaving";
import { People } from "./account/People";
import { Services } from "./account/Services";

export function SignIn() {
  useTitle("Sign in");
  const { state, signIn } = useAccount();
  const back = within(new URLSearchParams(useSearch()).get("back"));
  if (state === "in") return <Redirect to={back} replace />;
  return (
    <Invitation
      title={state === "off" ? "Plan without an account" : "Keep your days and your people"}
      minute={1140}
    >
      {state === "off" ? (
        <>
          <p>Sign-in is off here. We delete each guest day two days after you last open it.</p>
          <Link href={server ? "/new" : "/demo"} className="go">
            {server ? "Plan your day" : "Try a sample day"}
          </Link>
        </>
      ) : (
        <>
          <p>
            Open your days on any device. Remember who said no. Guest days expire two days after you last open
            them.
          </p>
          <button type="button" className="go" disabled={state === "loading"} onClick={() => signIn(back)}>
            {state === "loading" ? "One moment" : "Sign in or make an account"}
          </button>
          <Link className="quiet" href="/new">
            Plan without an account
          </Link>
        </>
      )}
      {server && (
        <Link className="quiet" href="/demo">
          Try a sample day
        </Link>
      )}
    </Invitation>
  );
}

const PATIENCE = 8000;

export function Callback() {
  useTitle("Signing in");
  const { state, signIn } = useAccount();
  const [late, setLate] = useState(false);
  const refused = new URLSearchParams(useSearch()).has("error");
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), PATIENCE);
    return () => clearTimeout(timer);
  }, []);
  if (state === "in") return <Redirect to="/days" replace />;
  if (!refused && !late && state !== "off") return <Moment says="Signing you in" />;
  return (
    <Invitation title="You’re still signed out">
      <p>{state === "off" ? "Sign-in is off here." : "Your days are still in this browser."}</p>
      {state !== "off" && (
        <button type="button" className="go" onClick={() => signIn("/days")}>
          Try again
        </button>
      )}
      <Link className={state === "off" ? "go" : "quiet"} href={server ? "/new" : "/demo"}>
        Continue without signing in
      </Link>
    </Invitation>
  );
}

export function Days() {
  useTitle("Your days");
  const { state, name, signOut } = useAccount();
  if (state === "off" || state === "out") return <Redirect to="/sign-in" replace />;
  if (state === "loading") return <Moment says="Opening your days" />;
  return (
    <div className="saved-days">
      <Header />
      <main>
        <div className="account-title">
          <h1>{name ? `${name}'s days` : "Your days"}</h1>
          <button type="button" className="quiet" onClick={signOut}>
            Sign out
          </button>
        </div>
        <DayList />
        <People />
        <Services />
        <Leaving />
      </main>
      <Footer />
    </div>
  );
}

function DayList() {
  const days = useQuery(api.account.days);
  const news = useQuery(api.google.heal.news);
  if (!days) return <p role="status">Opening your days</p>;
  return (
    <>
      {news && <Ahead news={news} />}
      <section className="day-list" aria-label="Your days">
        {days.length === 0 ? (
          <>
            <Strip day={blank(midnightOf(0))} className="unplanned" />
            <p>No days yet. Start with a sentence or two.</p>
          </>
        ) : (
          <ol>
            {days.map(({ day, midnight, says }) => (
              <li key={day}>
                <Link href={`/day/${day}`}>
                  <b>
                    <time>{dateOf(midnight)}</time>
                  </b>{" "}
                  <span>{says}</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
        <Link href="/new" className={news?.length ? "secondary" : "go"}>
          {days.length ? "Plan another day" : "Say your day"}
        </Link>
      </section>
    </>
  );
}
