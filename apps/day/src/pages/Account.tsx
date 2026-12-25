import { useQuery } from "convex/react";
import { SAMPLES } from "day-rules";
import { useEffect, useState } from "react";
import { Link, Redirect, useSearch } from "wouter";
import { api } from "../../convex/_generated/api";
import { useAccount, within } from "../live/account";
import { useTitle } from "../site/title";
import { viewOf } from "../town/view";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";
import { TownPrint } from "../ui/TownPrint";
import { dateOf } from "../ui/when";
import { Leaving } from "./account/Leaving";
import { People } from "./account/People";
import { Services } from "./account/Services";

const EVENING = viewOf(SAMPLES[0]!.day);

/** Sign-in is for keeping things. It never stands in front of the product, so this page also says how to go on without. */
export function SignIn() {
  useTitle("Sign in");
  const { state, signIn } = useAccount();
  const back = within(new URLSearchParams(useSearch()).get("back"));
  if (state === "in") return <Redirect to={back} replace />;
  return (
    <div className="page account">
      <Header />
      <main className="plain">
        <TownPrint id="real" view={EVENING} ink="#1d2a78" full={0} fade={0.2} className="town" label="" />
        <h1>Keep your days, and your people.</h1>
        <ul className="gets">
          <li>
            <b>Your days stay.</b> Without an account, a day is deleted two days after you last open it.
          </li>
          <li>
            <b>The same day on your phone and your laptop.</b> Start it here, look at it on the way.
          </li>
          <li>
            <b>We remember who said no to what.</b> So nobody gets asked the same thing twice.
          </li>
        </ul>
        {state === "off" ? (
          <p>This copy of the site has no sign-in set up. Everything else works.</p>
        ) : (
          <button type="button" className="go" disabled={state === "loading"} onClick={() => signIn(back)}>
            {state === "loading" ? "One moment" : "Sign in or make an account"}
          </button>
        )}
        <p>
          You don't need one to <Link href="/new">fix your day</Link> or to{" "}
          <Link href="/demo">break a made-up one</Link>.
        </p>
      </main>
      <Footer />
    </div>
  );
}

const PATIENCE = 8000;

/** Where the sign-in service sends you back to. Mostly it is gone before anybody can read it. */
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
  return (
    <div className="page account">
      <Header />
      <main className="plain">
        {refused || late || state === "off" ? (
          <>
            <h1>That did not sign you in.</h1>
            <p>Nothing is lost: your days are still in this browser.</p>
            <button type="button" className="go" onClick={() => signIn("/days")}>
              Try again
            </button>
          </>
        ) : (
          <p className="opening" role="status">
            Signing you in
          </p>
        )}
      </main>
    </div>
  );
}

export function Days() {
  useTitle("Your days");
  const { state, name, signOut } = useAccount();
  if (state === "off" || state === "out") return <Redirect to="/sign-in" replace />;
  return (
    <div className="page account">
      <Header>
        <button type="button" className="quiet" onClick={signOut}>
          Sign out
        </button>
      </Header>
      <main>
        {state === "in" ? (
          <>
            <h1>{name ? `${name}'s days` : "Your days"}</h1>
            <DayList />
            <People />
            <Services />
            <Leaving />
          </>
        ) : (
          <p className="opening" role="status">
            Opening your days
          </p>
        )}
      </main>
      <Footer />
    </div>
  );
}

function DayList() {
  const days = useQuery(api.account.days);
  if (!days) return null;
  return (
    <section className="days" aria-label="Your days">
      {days.length === 0 ? (
        <p>No days yet. The first one takes a sentence or two.</p>
      ) : (
        <ol>
          {days.map(({ day, midnight, says }) => (
            <li key={day}>
              <Link href={`/day/${day}`}>
                <b>{dateOf(midnight)}</b> <span>{says}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <Link href="/new" className="go">
        {days.length ? "Plan another day" : "Say your day"}
      </Link>
    </section>
  );
}
