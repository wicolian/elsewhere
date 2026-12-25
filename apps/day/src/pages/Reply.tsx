import { useMutation, useQuery } from "convex/react";
import { clock, inside } from "day-rules";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { api } from "../../convex/_generated/api";
import { useTitle } from "../site/title";
import { viewOf } from "../town/view";
import { Mark } from "../ui/Header";
import { Pins, thingPins } from "../ui/Pins";
import { TownPrint } from "../ui/TownPrint";
import { dateOf } from "../ui/when";
import { YesOrNo } from "./reply/YesOrNo";

type Letter = typeof api.replies.view._returnType;

/** What somebody sees who got a message: what it says, their part of the day, and a yes or a no. No account, no app. */
export function Reply() {
  const { token = "" } = useParams<{ token: string }>();
  const letter = useQuery(api.replies.view, { token });
  const open = useMutation(api.replies.open);
  const isPlayed = letter?.sample && letter.asks && letter.state === "sent";
  // The app answers for made-up people. Not while somebody is reading what they were asked.
  useEffect(() => {
    if (isPlayed) void open({ token }).catch(() => {});
  }, [isPlayed, open, token]);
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
  const { to, from, text, asks, state, partly, things, midnight, sample } = letter;
  const [tapped, setTapped] = useState(false);
  const [changing, setChanging] = useState(false);
  const day = useMemo(() => dayOf(things), [things]);
  const view = useMemo(() => viewOf(day, { found: [], hours: 3 }), [day]);
  const pins = useMemo(() => thingPins(day, new Set()), [day]);
  const answered = state === "yes" || state === "no";
  const [title, more] =
    sample && answered && !tapped
      ? [`${to} said ${state}.`, "On a made-up day the app answers for everybody. You were not quick enough."]
      : partly
        ? ["You said no to a part of it.", "They know, and the rest is a yes."]
        : SETTLED[asks || state !== "sending" ? state : "sent"];
  const needed = things.filter(({ needsYou }) => needsYou);
  return (
    <>
      <div className="letter">
        <h1>
          For {inside(to)}
          {!sample && <>, from {from ?? "whoever sent you this link"}</>}
        </h1>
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
        {asks && (state === "sent" || changing) ? (
          <YesOrNo
            token={token}
            things={needed}
            changing={changing}
            done={() => {
              setTapped(true);
              setChanging(false);
            }}
            back={() => setChanging(false)}
          />
        ) : (
          <Settled title={title} more={more}>
            {asks && state === "yes" && needed.length > 0 && !sample && (
              <button type="button" className="quiet" onClick={() => setChanging(true)}>
                Something came up, I can't after all
              </button>
            )}
          </Settled>
        )}
      </div>
    </>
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

type SettledProps = { title: string; more: string; children: React.ReactNode };

function Settled({ title, more, children }: SettledProps) {
  return (
    <div className="settled" role="status">
      <h2>{title}</h2>
      <p>{more}</p>
      {children}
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
