// The weekend on its own, and behind a link the one side of it that somebody was given. The front page begins with the same.
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useTitle } from "../../site/title";
import { Header } from "../../ui/Header";
import { Notice } from "../../ui/Notice";
import { Calm } from "./Calm";
import { CutOff, Own } from "./Own";
import { Phone } from "./Phone";
import { useIsCutOff, useLinkedSide } from "./side";

export default function WhatIf() {
  useTitle("Don’t ask. Show them.");
  const [place] = useLocation();
  const link = /^\/what-if\/([a-z0-9]+)/.exec(place)?.[1];
  return (
    <div className="weekend-page">
      <Header />
      <main>{link ? <Linked key={link} link={link} /> : <Own />}</main>
    </div>
  );
}

function Linked({ link }: { link: string }) {
  const [notice, tell] = useState<string | null>(null);
  const isCutOff = useIsCutOff();
  const { side, problem } = useLinkedSide(link);
  const own = (
    <Link className="go" href="/">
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
      <p className="weekend-lead">
        {isDad && side.seen.dad === "played"
          ? "Our own Dad answers right now. Mia can give him back to you."
          : `${isDad ? "Mia" : "Dad"} can’t see what only you have.`}
      </p>
      <div className="weekend-pair one">
        <Phone side={side} isFront isApart tell={tell} onward={{ href: "/", says: "Start my own weekend" }} />
      </div>
      <CutOff is={isCutOff} />
      <Notice says={notice} close={() => tell(null)} />
    </>
  );
}
