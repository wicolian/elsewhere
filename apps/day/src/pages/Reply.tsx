import { useMutation, useQuery } from "convex/react";
import { inside, list } from "day-rules";
import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { api } from "../../convex/_generated/api";
import { useTitle } from "../site/title";
import { faceOf, Film } from "./day/Film";
import { Header } from "../ui/Header";
import { dateOf } from "../ui/when";
import { actorOf, TheirPart, type Letter } from "./reply/Part";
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
  const needed = things.filter(({ needsYou }) => needsYou);
  const canAnswer = asks && (state === "sent" || (state === "yes" && changing));
  const close = () => {
    select(null);
    setChanging(false);
  };
  return (
    <article className="invitation">
      <div className="address">
        {actor && actor.role !== "desk" && (
          <span
            className="actor"
            aria-hidden="true"
            style={{ backgroundImage: "url(/toys/person" + (actor.ink % 5) + ".webp)" }}
          />
        )}
        <div>
          <h1>{sample && asks && state === "sent" ? `Reply as ${inside(to)}` : `For ${inside(to)}`}</h1>
          <p>
            {sample ? (
              "This is a made-up day."
            ) : (
              <>
                {from && <>From {from}, </>}
                {dateOf(midnight)}
              </>
            )}
          </p>
        </div>
      </div>
      <TheirPart letter={letter} cant={canAnswer ? cant : null} />
      <div className="message">
        {film?.url && canAnswer && <Film face={faceOf(film.toy)} url={film.url} />}
        <p className="bubble">{text}</p>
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
