import type { Day } from "day-rules";
import { useMemo, useState } from "react";
import { worthSaying } from "../../../convex/talk/rules";
import { useVoice } from "../../live/speech/useVoice";
import { sentence } from "../../live/problem";
import type { Answer, DayApp, Plan } from "../../live/types";
import { Mic } from "../../ui/Mic";
import { OnFilm } from "./Crew";

type Props = { app: DayApp; plan: Plan; real: Day; day: Day; tell(problem: string): void };
/** Whoever made this plan. Say what should be different, and it changes its plan and answers. */
export function Planner({ app, plan, real, day, tell }: Props) {
  const { hears, talk } = app;
  const [text, write] = useState("");
  const [isThinking, think] = useState(false);
  const [answer, setAnswer] = useState<Answer & { isMute?: true }>();
  const [isMoving, move] = useState(true);
  const voice = useVoice();
  const hint = useMemo(() => worthSaying(real, day), [real, day]);
  if (!talk) return null;
  const canTalk = app.state!.mine;
  const { aloud } = talk;
  if (!canTalk && !aloud) return null;

  const speak = (what: "plan" | "answer") =>
    voice.say(() => aloud!(plan.key, what)).catch((error) => tell(sentence(error)));
  const wait = async (answer: () => Promise<Answer>) => {
    think(true);
    try {
      setAnswer(await answer());
      move(true);
      write("");
      return true;
    } catch (error) {
      tell(sentence(error));
      return false;
    } finally {
      think(false);
    }
  };
  const ask = async (asked: string, isSpoken: boolean) => {
    if (!asked.trim() || isThinking) return;
    write(asked);
    const isAnswered = await wait(() => talk.say(plan.key, asked.trim()));
    // Out loud only to somebody who spoke. Whoever typed may sit in a quiet room.
    if (isAnswered && isSpoken && aloud) void speak("answer");
  };
  const undo = async () => {
    voice.hush();
    const problem = await talk.undo(plan.key);
    if (problem) tell(problem);
    setAnswer(
      problem
        ? { ...answer!, changed: false }
        : { says: "It is back the way it was.", changed: false, follows: "", offers: [], isMute: true },
    );
  };
  const hear = aloud && !answer?.isMute && !isThinking && (
    <button
      type="button"
      className="quiet"
      onClick={() => {
        if (voice.state) return voice.hush();
        voice.ready();
        void speak(answer ? "answer" : "plan");
      }}
    >
      {voice.state ? "Stop" : answer ? "Hear it" : "Hear the plan"}
    </button>
  );

  return (
    <section
      className={`planner ${answer || isThinking ? "answered" : canTalk && hint ? "hinted" : ""}`}
      aria-label="Talk to this planner"
    >
      <div className={`speech ${voice.state === "saying" ? "saying" : ""}`}>
        <OnFilm
          of={plan.key}
          does={voice.state === "saying" ? "talk" : isMoving ? "nod" : null}
          ended={() => move(false)}
          voice={voice}
        />
        <div className="says" role="status">
          {isThinking ? (
            <span className="thinking" aria-label="Thinking">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <>
              <p>{answer?.says ?? (canTalk ? "Want something different? Tell me." : plan.says)}</p>
              {answer?.changed && <p className="follows">{answer.follows}</p>}
            </>
          )}
        </div>
        <div className="acts">
          {hear}
          {answer?.changed && !isThinking && (
            <button type="button" className="chip" onClick={() => void undo()}>
              Undo
            </button>
          )}
          {!answer && !isThinking && !voice.state && canTalk && hint && (
            <button type="button" className="chip" onClick={() => void ask(hint, false)}>
              {hint}
            </button>
          )}
        </div>
      </div>
      {!!answer?.offers.length && !isThinking && (
        <div className="offers">
          {answer.offers.map((offer) => (
            <button
              key={offer.says}
              type="button"
              className="chip"
              onClick={() => {
                voice.hush();
                void wait(() => talk.take(plan.key, offer));
              }}
            >
              {offer.says}
            </button>
          ))}
        </div>
      )}
      {canTalk && (
        <form
          className={`line ${text.trim() ? "written" : ""}`}
          onSubmit={(event) => {
            event.preventDefault();
            voice.hush();
            void ask(text, false);
          }}
        >
          {hears && (
            <Mic
              heard={write}
              said={(all) => void ask(all, true)}
              begin={voice.ready}
              tell={tell}
              disabled={isThinking}
            />
          )}
          <input
            value={text}
            onChange={(event) => write(event.target.value)}
            aria-label="Tell this planner what should change"
            placeholder="Tell me what to change"
            maxLength={280}
            enterKeyHint="send"
            readOnly={isThinking}
          />
          <button type="submit" className="send" disabled={isThinking || !text.trim()}>
            Tell it
          </button>
        </form>
      )}
    </section>
  );
}
