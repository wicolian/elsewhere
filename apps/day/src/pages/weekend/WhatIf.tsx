import { useEffect, useState } from "react";
import { visitor } from "../../live/visitor";
import { useTitle } from "../../site/title";
import { Header } from "../../ui/Header";
import { Notice } from "../../ui/Notice";
import { Alone } from "./Alone";
import { useIsCutOff, useOwnWeekend } from "./side";
import "./weekend.css";

const SMALL = "(max-width: 859px)";
export function useIsSmall() {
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
  return (
    <div className="weekend-page">
      <Header />
      <main>
        <h1>Don’t ask. Show them.</h1>
        <Own />
      </main>
    </div>
  );
}

function Own() {
  const { mia, dad, problem, retry } = useOwnWeekend(visitor());
  const [notice, tell] = useState<string | null>(null);
  const isSmall = useIsSmall(),
    isCutOff = useIsCutOff();
  if (problem)
    return (
      <div className="weekend-calm">
        <h2>{problem}</h2>
        <button type="button" className="go" onClick={retry}>
          Try again
        </button>
      </div>
    );
  if (!mia.seen || !dad.seen)
    return (
      <p className="weekend-calm" role="status">
        Setting up a weekend
      </p>
    );
  return (
    <>
      <Alone mia={mia} dad={dad} isSmall={isSmall} beDad={() => void dad.act.play("person")} tell={tell} />
      {isCutOff && <CutOff />}
      <Notice says={notice} close={() => tell(null)} />
    </>
  );
}

export const CutOff = () => (
  <p className="weekend-cut" role="status">
    No connection. Nothing is lost, it goes on when you are back.
  </p>
);
