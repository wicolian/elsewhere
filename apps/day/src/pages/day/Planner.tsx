import type { Day } from "day-rules";
import { useMemo, useState } from "react";
import { selfOf } from "../../../convex/talk/cast";
import { pitch } from "../../../convex/talk/pitch";
import { worthSaying } from "../../../convex/talk/rules";
import { useVoice } from "../../live/speech/useVoice";
import { sentence } from "../../live/problem";
import type { Answer, DayApp, Plan } from "../../live/types";
import { Mic } from "../../ui/Mic";
import { OnFilm } from "./Crew";
import { filmOf } from "./pitches";
import { timeFor, Words } from "./Words";

type Props = {
  app: DayApp;
  plan: Plan;
  real: Day;
  day: Day;
  /** What does not work in it since they changed something. Then the plan can't be kept, and it says so itself. */
  why?: string;
  tell(problem: string): void;
};
/** Whether anybody says a word here. */
export const speaks = ({ talk, state }: DayApp) => !!talk && (state!.mine || !!talk.aloud);
/** Whoever made this plan. Say what should be different, and it changes its plan and answers. */
export function Planner({ app, plan, real, day, why, tell }: Props) {
  const { hears, talk } = app;
  const [text, write] = useState("");
  const [isThinking, think] = useState(false);
  const [answer, setAnswer] = useState<Answer & { isMute?: true }>();
  const [isMoving, move] = useState(true);
  const voice = useVoice();
  /** What it says for its plan, as it is now */
  const words = useMemo(
    () => (plan.doing === null ? pitch(plan.key, real, day, plan) : null),
    [plan, real, day],
  );
  // It only knows that the hours would fit. "Can the work meeting be later?" is no question on the day a dog dies.
  const hint = useMemo(() => (real.friend ? null : worthSaying(real, day)), [real, day]);
  if (!talk || !speaks(app)) return null;
  const canTalk = app.state!.mine;
  const { aloud } = talk;
  /** Its cheerful line is not true any more. What it has just said about the trouble still is. */
  const trouble = answer && !answer.changed ? undefined : why;

  const speak = (what: "pitch" | "own") =>
    voice.say(() => aloud!(plan.key, what)).catch((error) => tell(sentence(error)));
  const wait = async (answer: () => Promise<Answer>) => {
    think(true);
    try {
      setAnswer(await answer());
      move(true);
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
    // The line is free at once: what they type while it thinks is what they say next.
    write("");
    const isAnswered = await wait(() => talk.say(plan.key, asked.trim()));
    if (!isAnswered) write((next) => next || asked);
    // Out loud only to somebody who spoke. Whoever typed may sit in a quiet room.
    if (isAnswered && isSpoken && aloud) void speak("own");
  };
  const undo = async () => {
    voice.hush();
    const problem = await talk.undo(plan.key);
    if (problem) tell(problem);
    setAnswer(
      problem
        ? { ...answer!, changed: false }
        : {
            ...{ own: selfOf(plan.key)!.undo, facts: "", aloud: "", follows: "" },
            ...{ changed: false, offers: [], isMute: true },
          },
    );
  };
  const hear = aloud && !trouble && !answer?.isMute && !isThinking && (
    <button
      type="button"
      className="quiet"
      onClick={() => {
        if (voice.state) return voice.hush();
        voice.ready();
        void speak(answer ? "own" : "pitch");
      }}
    >
      {voice.state ? "Stop" : "Hear it"}
    </button>
  );

  const isSaying = voice.state === "saying";
  const own = trouble ?? answer?.own ?? words ?? plan.says;
  /** Of what it says out loud its own line is only the beginning. */
  const share = answer?.aloud ? own.length / answer.aloud.length : 1;
  // Nobody hears an answer to what was typed. It comes up all the same, as fast as you read.
  const lasts = isSaying ? voice.lasts() * share : answer ? timeFor(own) / 3 : null;
  return (
    <section
      className={`planner ${answer || isThinking ? "answered" : ""}`}
      aria-label="Talk to this planner"
    >
      <div className={`speech ${isSaying ? "saying" : ""}`}>
        <OnFilm
          of={plan.key}
          does={isSaying ? "talk" : isMoving ? "nod" : null}
          ended={() => move(false)}
          voice={voice}
          filmed={answer || trouble ? null : words && filmOf(plan.key, words)}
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
              <p className={trouble ? "own wrong" : "own"}>
                <Words says={own} lasts={lasts} />
              </p>
              {!trouble && answer?.facts && <p className="facts">{answer.facts}</p>}
              {!trouble && answer?.changed && <p className="facts">{answer.follows}</p>}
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
          {!answer && !trouble && !isThinking && !voice.state && canTalk && hint && (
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
          />
          <button type="submit" className="send" disabled={isThinking || !text.trim()}>
            Tell it
          </button>
        </form>
      )}
    </section>
  );
}
