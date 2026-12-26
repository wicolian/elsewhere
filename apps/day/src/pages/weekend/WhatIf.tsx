import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { orTell } from "../../live/problem";
import { visitor } from "../../live/visitor";
import { useTitle } from "../../site/title";
import { Header } from "../../ui/Header";
import { Notice } from "../../ui/Notice";
import { isCalm } from "../day/films";
import { Alone } from "./Alone";
import { Lend } from "./Lend";
import { Pair } from "./Pair";
import { Phone } from "./Phone";
import { useIsCutOff, useLinkedSide, useOtherTab, useOwnWeekend } from "./side";
import "./weekend.css";

const SMALL = "(max-width: 859px)";
function useIsSmall() {
  const [is, set] = useState(() => matchMedia(SMALL).matches);
  useEffect(() => {
    const query = matchMedia(SMALL),
      look = () => set(query.matches);
    query.addEventListener("change", look);
    return () => query.removeEventListener("change", look);
  }, []);
  return is;
}

export default function WhatIf() {
  useTitle("Don’t ask. Show them.");
  const [place] = useLocation();
  const link = /^\/what-if\/([a-z0-9]+)/.exec(place)?.[1];
  const [notice, tell] = useState<string | null>(null);
  const isCutOff = useIsCutOff();
  return (
    <div className="weekend-page">
      <Header />
      <main>{link ? <Linked key={link} link={link} tell={tell} /> : <Own tell={tell} />}</main>
      {isCutOff && (
        <p className="weekend-cut" role="status">
          No connection. Nothing is lost, it goes on when you are back.
        </p>
      )}
      <Notice says={notice} close={() => tell(null)} />
    </div>
  );
}

const Title = () => <h1>Don’t ask. Show them.</h1>;

/** The buttons are below the phones, and what they change is above. */
const toTop = () => scrollTo({ top: 0, behavior: isCalm() ? "auto" : "smooth" });

function Own({ tell }: { tell(says: string | null): void }) {
  const { mia, dad, problem, retry } = useOwnWeekend(visitor());
  const isSmall = useIsSmall();
  const hasOther = useOtherTab();
  if (problem)
    return (
      <Calm says={problem}>
        <button type="button" className="go" onClick={retry}>
          Try again
        </button>
      </Calm>
    );
  if (!mia.seen || !dad.seen)
    return (
      <>
        <Title />
        <p className="weekend-calm" role="status">
          Setting up a weekend
        </p>
      </>
    );
  const isPlayed = mia.seen.dad === "played" && dad.seen.dad === "played";
  const play = async (who: "played" | "person") => {
    await orTell(tell, () => dad.act.play(who));
    // The button is below the phones, and what it changed is above it.
    scrollTo({
      top: 0,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };
  return (
    <>
      <Title />
      {isPlayed ? (
        <Alone mia={mia} dad={dad} isSmall={isSmall} beDad={() => void play("person")} tell={tell} />
      ) : (
        <Pair mia={mia} dad={dad} isSmall={isSmall} tell={tell} />
      )}
      <section className="weekend-next" aria-label="Go on">
        <Lend dad={dad} tell={tell} />
        <div className="weekend-small">
          {isPlayed ? (
            <button type="button" className="quiet" onClick={() => void play("person")}>
              Be Dad yourself
            </button>
          ) : (
            dad.seen.phones === 1 && (
              <button type="button" className="quiet" onClick={() => void play("played")}>
                Let Dad answer himself
              </button>
            )
          )}
          <button
            type="button"
            className="quiet"
            onClick={() => void orTell(tell, mia.act.again).then(toTop)}
          >
            Start over
          </button>
        </div>
        <p>
          {hasOther && "This weekend is open in another tab, too. Both show the same. "}
          Everybody here is made up. Dad’s face and voice were made once, with Hedra.
        </p>
      </section>
    </>
  );
}

function Linked({ link, tell }: { link: string; tell(says: string | null): void }) {
  const { side, problem } = useLinkedSide(link);
  const own = (
    <Link className="go" href="/what-if">
      Start my own weekend
    </Link>
  );
  if (problem)
    return (
      <Calm says={problem} under="A link opens on one phone only. Ask for a new one, or start your own.">
        {own}
      </Calm>
    );
  if (side.seen === null)
    return (
      <Calm says="This weekend is over." under="It is gone two days after the last visit.">
        {own}
      </Calm>
    );
  if (!side.seen)
    return (
      <p className="weekend-calm" role="status">
        Opening the weekend
      </p>
    );
  const isDad = side.seen.me === "dad";
  return (
    <>
      <h1>{isDad ? "You are Dad." : "You are Mia."}</h1>
      <p className="weekend-lead">{isDad ? "Mia" : "Dad"} can’t see what only you have.</p>
      <div className="weekend-pair one">
        <Phone side={side} isFront tell={tell} />
      </div>
    </>
  );
}

function Calm({ says, under, children }: { says: string; under?: string; children: React.ReactNode }) {
  return (
    <div className="weekend-calm">
      <h1>{says}</h1>
      {under && <p>{under}</p>}
      {children}
    </div>
  );
}
