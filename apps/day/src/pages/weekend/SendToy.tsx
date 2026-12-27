// Send a toy: it says your words on film, made for you by Hedra, and then Dad hears them and answers. If there can be no film,
// Dad hears them all the same.
import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { ASK_CHARS } from "../../../convex/sizes";
import { sentence } from "../../live/problem";
import type { Toy as Name } from "../../live/types";
import { visitor } from "../../live/visitor";
import { Film } from "../day/Film";
import { isCalm } from "../day/films";
import { faceOf } from "./faces";
import "./send-toy.css";

const TOYS: { key: Name; name: string }[] = [
  { key: "pink", name: "The toy in the pink shirt" },
  { key: "blue", name: "The toy with the blue cap" },
];
const EXAMPLE = "Dad, can you cook on Sunday instead?";

const FIELD = "toy-says";
/** From somewhere else on the page to here. */
export function goSend() {
  const field = document.getElementById(FIELD);
  // On a phone the keyboard would hide the button, and there are words in it already.
  if (matchMedia("(pointer: fine)").matches) field?.focus({ preventScroll: true });
  document
    .querySelector(".send-toy")
    ?.scrollIntoView({ block: "center", behavior: isCalm() ? "auto" : "smooth" });
}

type Props = {
  /** The secret of Mia's side, as soon as there is one. */
  seat: string | null | undefined;
  /** In the tap: something is going to be said out loud later. */
  ready(): void;
  /** Something is in their hand. Then the page stays where it is. */
  isHeld: boolean;
  /** Dad hears it. */
  tell(words: string): void;
};
export function SendToy({ seat, ready, isHeld, tell }: Props) {
  const isOn = useQuery(api.agents.film.on);
  const film = useQuery(api.weekend.film.last, seat ? { seat } : "skip");
  const make = useMutation(api.weekend.film.make);
  const [toy, pick] = useState<Name>("pink");
  const [text, write] = useState(EXAMPLE);
  const [problem, warn] = useState<string | null>(null);
  const [isSending, send] = useState(false);
  /** The one they asked for just now. One from before does not start by itself. */
  const [mine, own] = useState<string | null>(null);
  const [isAgain, again] = useState(false);
  /** Dad hears every film once. */
  const heard = useRef<string | null>(null);
  const [isHeard, hear] = useState(false);
  const pass = (id: string, words: string) => {
    if (heard.current === id) return;
    heard.current = id;
    hear(true);
    tell(words);
  };
  const isFailed = film?.state === "failed" && film.id === mine;
  useEffect(() => {
    if (isFailed) pass(film.id, film.says);
  }, [isFailed]);
  const isThere = film?.state === "ready" && film.id === mine;
  const place = useRef<HTMLElement>(null);
  // Half a minute is long. They may be back at the weekend, and this is what they asked for.
  useEffect(() => {
    if (isThere && !isHeld)
      place.current?.scrollIntoView({ block: "nearest", behavior: isCalm() ? "auto" : "smooth" });
  }, [isThere]);
  if (isOn === false) return null;

  async function go() {
    const says = text.trim();
    if (!says || isSending) return;
    ready();
    warn(null);
    send(true);
    try {
      own(await make({ seat: seat!, visitor: visitor(), toy, says }));
      again(false);
      hear(false);
    } catch (error) {
      warn(sentence(error));
      tell(says);
    } finally {
      send(false);
    }
  }
  const shown = film && !isAgain && film.state !== "failed" ? film : null;
  return (
    <section ref={place} className="send-toy" aria-label="Send a toy">
      {shown?.state === "ready" && shown.url ? (
        <>
          <Film
            key={shown.id}
            face={faceOf(shown.toy)}
            url={shown.url}
            play="Play your film"
            isDue={shown.id === mine}
            onEnd={() => shown.id === mine && pass(shown.id, shown.says)}
          />
          <div className="send-words">
            <h2>“{shown.says}”</h2>
            <p>
              Hedra made this film from your words.
              {shown.id === mine && (isHeard ? " Dad has heard it." : " Dad answers when it ends.")}
            </p>
            <button type="button" className="quiet" onClick={() => again(true)}>
              Send another
            </button>
          </div>
        </>
      ) : shown ? (
        <>
          <img className="send-face works" src={faceOf(shown.toy)} alt="" />
          <div className="send-words" role="status">
            <h2>“{shown.says}”</h2>
            <p>Hedra is filming your words. It takes about half a minute.</p>
            <span className="send-bar" aria-hidden="true">
              <i />
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="send-toys" role="radiogroup" aria-label="Who should ask him?">
            {TOYS.map(({ key, name }) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={toy === key}
                aria-label={name}
                onClick={() => pick(key)}
              >
                <img src={faceOf(key)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
          <form
            className="send-words"
            onSubmit={(event) => {
              event.preventDefault();
              void go();
            }}
          >
            <h2>Send a toy to ask Dad.</h2>
            <p>
              {problem ??
                (isFailed
                  ? "There was no film this time. Dad heard you anyway."
                  : "It says your words on film, and he answers.")}
            </p>
            <input
              id={FIELD}
              value={text}
              onChange={(event) => write(event.target.value)}
              onFocus={(event) => text === EXAMPLE && event.target.select()}
              maxLength={ASK_CHARS}
              aria-label="What the toy should ask Dad"
              placeholder={EXAMPLE}
              enterKeyHint="send"
            />
            <button type="submit" className="go" disabled={!seat || isSending || !text.trim()}>
              Film my words
            </button>
          </form>
        </>
      )}
    </section>
  );
}
