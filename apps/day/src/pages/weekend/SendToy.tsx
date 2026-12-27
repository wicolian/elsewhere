// Send a toy: it says your words at once, and then Dad hears them and answers. Hedra makes a film of it meanwhile. Then it can go
// to somebody real, too. If there can be no film and no voice, Dad hears the words all the same.
import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { ASK_CHARS } from "../../../convex/sizes";
import { BLUSHED, isRude } from "../../../convex/weekend/polite";
import { sentence } from "../../live/problem";
import { useVoice } from "../../live/speech/useVoice";
import type { Toy as Name } from "../../live/types";
import { visitor } from "../../live/visitor";
import { Film } from "../day/Film";
import { isCalm } from "../day/films";
import { faceOf } from "./faces";
import { Answered, useSent, Waiting } from "./Sent";
import { soundAt, Talker } from "./Talker";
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
  const isMine = !!film && film.id === mine;
  // Its voice is there long before the film. It speaks once by itself, and then it is Dad's turn.
  const voice = useVoice();
  const [spoke, speak] = useState<string | null>(null);
  const isSpeaking = voice.state !== null;
  const sayIt = (url: string) => voice.say(soundAt(url));
  useEffect(() => {
    if (!isMine || !film.voice || spoke === film.id) return;
    speak(film.id);
    // A phone that allows no sound now has a button for it, and Dad hears the words either way.
    void sayIt(film.voice)
      .catch(() => false)
      .then((isPlaying) => isPlaying || pass(film.id, film.says));
  }, [isMine, film?.voice]);
  useEffect(() => {
    if (isMine && !isSpeaking && spoke === film.id && !isAgain) pass(film.id, film.says);
  }, [isSpeaking]);
  const isFailed = film?.state === "failed" && isMine && !film.voice;
  useEffect(() => {
    if (isFailed) pass(film.id, film.says);
  }, [isFailed]);
  const link = useMutation(api.weekend.ask.link);
  const { sent, keep, see, forget } = useSent();
  const answer = sent?.answer;
  /** They were here when the answer came. */
  const [isAwaited, wait] = useState<string | null>(null);
  useEffect(() => {
    if (sent && !answer) wait(sent.token);
  }, [sent, answer]);
  const isThere = film?.state === "ready" && isMine;
  const isNews = !!answer && isAwaited === sent!.token;
  const isUnseen = !!answer && !sent!.isSeen;
  const place = useRef<HTMLElement>(null);
  // Half a minute is long. They may be back at the weekend, and this is what they asked for.
  useEffect(() => {
    if ((isThere && spoke !== film.id && !isHeld) || isUnseen)
      place.current?.scrollIntoView({ block: "nearest", behavior: isCalm() ? "auto" : "smooth" });
    if (isUnseen) see();
  }, [isThere, isUnseen]);
  if (isOn === false) return null;

  async function go() {
    const says = text.trim();
    if (!says || isSending) return;
    if (isRude(says)) return warn(BLUSHED);
    ready();
    voice.ready();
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
  async function out() {
    voice.ready();
    try {
      keep(await link({ seat: seat!, film: film!.id }));
    } catch (error) {
      warn(sentence(error));
    }
  }
  // One that is out in the world stays here until they want another, whatever becomes of this weekend.
  const shown = sent ?? (film && !isAgain && (film.state !== "failed" || film.voice) ? film : null);
  const startOver = () => {
    again(true);
    forget();
  };
  const another = (
    <button type="button" className="quiet" onClick={startOver}>
      Say something else
    </button>
  );
  return (
    <section ref={place} className="send-toy" aria-label="Send a toy">
      {shown && answer ? (
        <>
          <Answered key={sent!.token} sent={sent!} voice={voice} isNews={isNews} />
          <div className="send-words" role="status">
            <p>You asked: “{shown.says}”</p>
            <h2>“{answer.aloud}”</h2>
            {another}
          </div>
        </>
      ) : shown && (shown.voice || shown.url) ? (
        <>
          {shown.url && !isSpeaking ? (
            <Film
              key={shown.url}
              face={faceOf(shown.toy)}
              url={shown.url}
              play="Play the film"
              isDue={isMine && !sent && spoke !== film.id}
              onEnd={() => isMine && pass(film.id, film.says)}
            />
          ) : (
            <Talker
              toy={shown.toy}
              voice={voice}
              play="Hear it"
              hear={() => void sayIt(shown.voice!).catch(() => {})}
            />
          )}
          <div className="send-words">
            <h2>“{shown.says}”</h2>
            {sent ? (
              <Waiting sent={sent} />
            ) : (
              <>
                <p role="status">
                  {film?.state === "making"
                    ? "Hedra is making a film of it."
                    : shown.url
                      ? "Hedra has made a film of it."
                      : "There is no film this time, but it can talk."}
                  {isMine && isHeard && " Dad is answering above."}
                </p>
                <button type="button" className="go" onClick={() => void out()}>
                  Send it to somebody real
                </button>
              </>
            )}
            {another}
          </div>
        </>
      ) : shown ? (
        <>
          <img className="send-face works" src={faceOf(shown.toy)} alt="" />
          <div className="send-words" role="status">
            <h2>“{shown.says}”</h2>
            <p>The toy is learning your words.</p>
            <span className="send-bar" aria-hidden="true">
              <i />
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="send-toys" role="radiogroup" aria-label="Who should ask?">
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
            <h2>Let a toy ask for you.</h2>
            <p>
              {problem ??
                (isFailed
                  ? "There was no film this time. Dad heard you anyway."
                  : "Dad answers it. Then send it to somebody real.")}
            </p>
            <input
              id={FIELD}
              value={text}
              onChange={(event) => write(event.target.value)}
              onFocus={(event) => text === EXAMPLE && event.target.select()}
              maxLength={ASK_CHARS}
              aria-label="What the toy should ask"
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
