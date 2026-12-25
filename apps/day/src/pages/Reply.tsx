import { useMutation, useQuery } from "convex/react";
import { clock } from "day-rules";
import { useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { api } from "../../convex/_generated/api";
import { sentence } from "../live/day";
import { useTitle } from "../site/title";
import { viewOf } from "../town/view";
import { Mark } from "../ui/Header";
import { Notice } from "../ui/Notice";
import { Pins, thingPins } from "../ui/Pins";
import { TownPrint } from "../ui/TownPrint";
import { dateOf } from "../ui/when";

type Letter = typeof api.replies.view._returnType;

/** What somebody sees who got a message: what it says, their part of the day, and a yes or a no. No account, no app. */
export function Reply() {
  const { token = "" } = useParams<{ token: string }>();
  const letter = useQuery(api.replies.view, { token });
  useTitle(letter ? `A message for ${letter.to}` : "A message");
  return (
    <div className="page reply">
      <header className="top">
        <Link href="/" className="brand" aria-label="Elsewhere, home">
          <Mark /> Elsewhere
        </Link>
      </header>
      <main>
        {letter ? (
          <Message letter={letter} token={token} />
        ) : (
          <p className="opening" role="status">
            Opening your message
          </p>
        )}
      </main>
    </div>
  );
}

function Message({ letter, token }: { letter: Letter; token: string }) {
  const { to, text, asks, state, things, midnight, sample } = letter;
  const [tapped, setTapped] = useState(false);
  const day = useMemo(() => dayOf(things), [things]);
  const view = useMemo(() => viewOf(day, { found: [], hours: 3 }), [day]);
  const pins = useMemo(() => thingPins(day, new Set()), [day]);
  const answered = state === "yes" || state === "no";
  const [title, more] =
    sample && answered && !tapped
      ? [`${to} said ${state}.`, "On a made-up day the app answers for everybody. You were not quick enough."]
      : SETTLED[asks || state !== "sending" ? state : "sent"];
  return (
    <>
      <div className="letter">
        <h1>For {to}</h1>
        <p className="said">{text}</p>
      </div>
      {things.length > 0 && (
        <TownPrint
          id="mine"
          view={view}
          fade={0.14}
          className="town"
          label="Your part of the day, drawn as a road."
        >
          <Pins print="mine" pins={pins} />
        </TownPrint>
      )}
      <div className="answer">
        <ul className="mine">
          {day.things.map((thing) => (
            <li key={thing.key}>
              <b>{thing.title}</b>{" "}
              {thing.state === "on" ? `${clock(thing.start)} to ${clock(thing.end)}` : "is off"}
              {thing.state === "on" && thing.where !== thing.title && `, ${thing.where}`}
            </li>
          ))}
          <li>{sample ? "This day is made up. Nobody is waiting for you." : dateOf(midnight)}</li>
        </ul>
        {asks && state === "sent" ? (
          <YesOrNo token={token} done={() => setTapped(true)} />
        ) : (
          <Settled title={title} more={more} />
        )}
      </div>
    </>
  );
}

function YesOrNo({ token, done }: { token: string; done(): void }) {
  const answer = useMutation(api.replies.answer);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const say = (what: "yes" | "no") => {
    setBusy(true);
    answer({ token, answer: what, note })
      .then(done)
      .catch((error: unknown) => setProblem(sentence(error)))
      .finally(() => setBusy(false));
  };
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={200}
        aria-label="Add a few words, if you like"
        placeholder="Add a few words, if you like"
      />
      <div className="acts">
        <button type="button" className="go" disabled={busy} onClick={() => say("yes")}>
          Yes, that works
        </button>
        <button type="button" className="go no" disabled={busy} onClick={() => say("no")}>
          Sorry, no
        </button>
      </div>
      <Notice says={problem} close={() => setProblem(null)} />
    </form>
  );
}

const SETTLED: Record<Letter["state"], [string, string]> = {
  yes: ["You said yes. Thank you.", "They saw it the moment you tapped."],
  no: ["You said no, and that is fine.", "They know, and they are finding another way."],
  replaced: ["This has changed since.", "There is a newer message for you."],
  sent: ["You don't have to do anything.", "This is only so you know."],
  sending: ["This message is on its way.", "You can answer in a moment."],
  held: ["This message has not been sent yet.", "You can answer once it is."],
  unneeded: ["This is not needed any more.", "You don't have to do anything."],
};

function Settled({ title, more }: { title: string; more: string }) {
  return (
    <div className="settled" role="status">
      <h2>{title}</h2>
      <p>{more}</p>
      <p>
        Is your own day coming apart? <Link href="/new">Say what went wrong</Link>
      </p>
    </div>
  );
}

/** Just their part of the day, as a day of its own. */
function dayOf(things: Letter["things"]) {
  return {
    ...{
      minute: Math.min(24 * 60, ...things.map((thing) => thing.start)),
      travel: 0,
      wrong: null,
      blocks: [],
    },
    people: [{ key: "you", name: "You", role: "you" as const, side: "home" as const, ink: 0 }],
    things: things
      .toSorted((a, b) => a.start - b.start)
      .map((thing, place) => ({
        ...{
          key: String(place),
          title: thing.title,
          place: thing.place,
          where: thing.where,
          state: thing.state,
        },
        ...{ start: thing.start, end: thing.end, doer: thing.yours ? "you" : "them", with: [] },
        ...{ weight: 2 as const, firm: [], light: false, stuck: null },
      })),
  };
}
