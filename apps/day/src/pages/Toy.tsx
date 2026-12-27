// What opens for a real person: a toy that says what somebody asks them, and two buttons. Their answer is on the other screen
// the moment they tap.
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "wouter";
import { api } from "../../convex/_generated/api";
import { ASK_CHARS } from "../../convex/sizes";
import { sentence } from "../live/problem";
import { useVoice } from "../live/speech/useVoice";
import { useTitle } from "../site/title";
import { Header } from "../ui/Header";
import { Film } from "./day/Film";
import { faceOf } from "./weekend/faces";
import { soundAt, Talker } from "./weekend/Talker";
import "./weekend/send-toy.css";

/** What stands behind the #. A second link opened in the same tab is another toy. */
const useHash = () =>
  useSyncExternalStore(
    (tell) => (addEventListener("hashchange", tell), () => removeEventListener("hashchange", tell)),
    () => location.hash.slice(1),
  );

export function Toy() {
  const token = useHash();
  const toy = useQuery(api.weekend.ask.view, { token });
  const open = useMutation(api.weekend.ask.open),
    reply = useMutation(api.weekend.ask.reply);
  const voice = useVoice();
  const [words, write] = useState("");
  const [problem, warn] = useState<string | null>(null);
  const [isSending, send] = useState(false);
  useTitle("A toy has a question for you");
  const isHere = !!toy;
  useEffect(() => {
    if (isHere) void open({ token }).catch(() => {});
  }, [isHere, token]);

  async function answer(yes: boolean) {
    warn(null);
    send(true);
    try {
      await reply({ token, yes, says: words });
    } catch (error) {
      warn(sentence(error));
    } finally {
      send(false);
    }
  }
  return (
    <div className="toy-page">
      <Header />
      <main>
        {toy === undefined ? (
          <p role="status">A toy is on its way</p>
        ) : toy === null ? (
          <>
            <h1>This toy has gone home.</h1>
            <p>Ask them to send another one, or send one yourself.</p>
            <Link className="go" href="/#toy">
              Send a toy
            </Link>
          </>
        ) : (
          <>
            {/* The voice is enough. When the film comes while they listen, it waits. */}
            {toy.url && !voice.state ? (
              <Film face={faceOf(toy.toy)} url={toy.url} play="Hear it" />
            ) : (
              <Talker
                toy={toy.toy}
                voice={voice}
                play={toy.voice ? "Hear it" : undefined}
                hear={() => void voice.say(soundAt(toy.voice!)).catch(() => {})}
              />
            )}
            <h1>“{toy.says}”</h1>
            {toy.answer ? (
              <div className="toy-done" role="status">
                <p>You said: “{toy.answer.aloud}” It is on their screen now.</p>
                <Link className="go" href="/#toy">
                  Send a toy back
                </Link>
              </div>
            ) : (
              <form className="toy-answer" onSubmit={(event) => event.preventDefault()}>
                <input
                  value={words}
                  onChange={(event) => write(event.target.value)}
                  maxLength={ASK_CHARS}
                  aria-label="A few words with your answer"
                  placeholder="Add a few words"
                  autoComplete="off"
                />
                <div>
                  <button type="button" className="go" disabled={isSending} onClick={() => void answer(true)}>
                    Yes
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={isSending}
                    onClick={() => void answer(false)}
                  >
                    I can’t
                  </button>
                </div>
                <p role="status">{problem ?? "The other toy says your answer to them."}</p>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}
