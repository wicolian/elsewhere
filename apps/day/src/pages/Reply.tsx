import { useMutation, useQuery } from "convex/react";
import { inside, list, upper } from "day-rules";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { api } from "../../convex/_generated/api";
import { useTitle } from "../site/title";
import { Film } from "./day/Film";
import { faceOf } from "./weekend/faces";
import { Changes, TheirStrip, Who, whyIn } from "./day/TheirDay";
import { Header } from "../ui/Header";
import { dateOf } from "../ui/when";
import { actorOf, showsOf, type Letter } from "./reply/Part";
import { YesOrNo } from "./reply/YesOrNo";
import "./reply/reply.css";

export function Reply() {
  const { token = "" } = useParams<{ token: string }>();
  const letter = useQuery(api.replies.view, { token });
  const open = useMutation(api.replies.open);
  const isPlayed = letter?.sample && letter.asks && letter.state === "sent";
  // The app answers for sample people. Give the person reading the message the first turn.
  useEffect(() => {
    if (isPlayed) void open({ token }).catch(() => {});
  }, [isPlayed, open, token]);
  useTitle(letter ? `A message for ${letter.to}` : "A message");
  return (
    <div className="reply-page">
      <Header />
      <main>
        {letter ? (
          <Message key={token} letter={letter} token={token} />
        ) : (
          <p role="status">Opening your message</p>
        )}
      </main>
    </div>
  );
}

function Message({ letter, token }: { letter: Letter; token: string }) {
  const { to, from, text, asks, state, things, midnight, sample, film } = letter;
  const [changing, setChanging] = useState(false);
  const [cant, select] = useState<string[] | null>(null);
  const actor = actorOf(letter);
  // Nobody of a real day is known here by more than their name.
  const ink = actor && actor.role !== "desk" ? actor.ink : undefined;
  const needed = things.filter(({ needsYou }) => needsYou);
  const canAnswer = asks && (state === "sent" || (state === "yes" && changing));
  const shows = useMemo(() => showsOf(letter), [letter]);
  const why = whyIn(text);
  // What they can't do loses its colour again, and all of it when they said no.
  const lost =
    state === "no"
      ? things.filter((one) => !letter.partly || letter.refused.includes(one.title)).map(({ key }) => key)
      : canAnswer
        ? (cant ?? [])
        : [];
  const close = () => {
    select(null);
    setChanging(false);
  };
  return (
    <article className="invitation">
      <div className="address">
        {ink !== undefined && <Who name={to} ink={ink} />}
        <div>
          <h1>
            {needed.length || shows.length
              ? `${inside(to).replace(/^\p{Ll}/u, upper)}’s day`
              : `For ${inside(to)}`}
          </h1>
          <p>
            {sample ? (
              asks && state === "sent" ? (
                `A made-up day. You are ${inside(to)}.`
              ) : (
                "This is a made-up day."
              )
            ) : (
              <>
                {from && <>From {from}, </>}
                {dateOf(midnight)}
              </>
            )}
          </p>
        </div>
      </div>
      {!!shows.length && (
        <div className="their-part">
          {why && <p className="because">“{why}”</p>}
          <TheirStrip shows={shows} ink={ink} big cant={lost} />
          {!(canAnswer && cant) && <Changes shows={shows} />}
        </div>
      )}
      <div className="message">
        {film?.url && canAnswer && <Film face={faceOf(film.toy)} url={film.url} />}
        {canAnswer ? (
          <YesOrNo token={token} things={needed} cant={cant} pick={select} changing={changing} done={close} />
        ) : (
          <Receipt letter={letter}>
            {asks && state === "yes" && needed.length > 0 && !sample && (
              <button type="button" className="quiet" onClick={() => setChanging(true)}>
                Something came up, I can't after all
              </button>
            )}
          </Receipt>
        )}
        <p className="bubble">{text}</p>
      </div>
    </article>
  );
}

const SETTLED: Record<Exclude<Letter["state"], "yes" | "no">, string> = {
  replaced: "There’s a newer message for you.",
  sent: "No reply needed.",
  sending: "You can reply in a moment.",
  held: "This message hasn’t been sent yet.",
  unneeded: "This is no longer needed.",
};

function Receipt({ letter, children }: { letter: Letter; children: React.ReactNode }) {
  const { state, to, sample, partly, refused, note } = letter;
  const answered = state === "yes" || state === "no";
  const who = sample ? to : "You";
  const title = partly
    ? `${who} said no to this: ${list(refused)}.`
    : answered
      ? `${who} said ${state}.`
      : SETTLED[state];
  return (
    <section className="receipt" role="status">
      <h2>{title}</h2>
      {partly && <p>Yes to the rest.</p>}
      {note && <p>{note}</p>}
      {children}
      {state !== "sending" && state !== "held" && (
        <Link className="quiet" href="/new">
          Plan your own day
        </Link>
      )}
    </section>
  );
}
