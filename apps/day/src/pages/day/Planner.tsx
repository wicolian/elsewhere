import { nameThing, type Day } from "day-rules";
import { useState } from "react";
import { useVoice } from "../../live/speech/useVoice";
import { sentence } from "../../live/problem";
import type { DayApp, Plan } from "../../live/types";
import { Mic } from "../../ui/Mic";
import { Face } from "./Care";

/** Two toys that are never somebody in a day, and look like the voices these planners have. */
const REDHEADS = new Set(["ask", "home", "evening", "people"]);

type Props = { app: DayApp; plan: Plan; day: Day; tell(problem: string): void };
/** Whoever made this plan. Say what should be different, and it changes its plan and answers. */
export function Planner({ app, plan, day, tell }: Props) {
  const { hears, talk } = app;
  const [text, write] = useState("");
  const [isThinking, think] = useState(false);
  const [answer, setAnswer] = useState<{ says: string; changed: boolean; isMute?: true }>();
  const voice = useVoice();
  if (!talk) return null;
  const canTalk = app.state!.mine;
  const { aloud } = talk;
  if (!canTalk && !aloud) return null;

  const speak = (what: "plan" | "answer") =>
    voice.say(() => aloud!(plan.key, what)).catch((error) => tell(sentence(error)));
  const ask = async (asked: string, isSpoken: boolean) => {
    if (!asked.trim() || isThinking) return;
    write(asked);
    think(true);
    try {
      setAnswer(await talk.say(plan.key, asked.trim()));
      write("");
      // Out loud only to somebody who spoke. Whoever typed may sit in a quiet room.
      if (isSpoken && aloud) void speak("answer");
    } catch (error) {
      tell(sentence(error));
    } finally {
      think(false);
    }
  };
  const undo = async () => {
    voice.hush();
    const problem = await talk.undo(plan.key);
    if (problem) tell(problem);
    setAnswer(
      problem
        ? { ...answer!, changed: false }
        : { says: "It is back the way it was.", changed: false, isMute: true },
    );
  };

  return (
    <section className="planner" aria-label="Talk to this planner">
      <div className={`speech ${answer ? "answered" : ""} ${voice.state === "saying" ? "saying" : ""}`}>
        <Face toy={REDHEADS.has(plan.key) ? 6 : 5} />
        <p role="status">
          {isThinking ? (
            <span className="thinking" aria-label="Thinking">
              <i />
              <i />
              <i />
            </span>
          ) : (
            (answer?.says ?? (canTalk ? "Want something different? Tell me." : plan.says))
          )}
        </p>
        {!isThinking && (
          <div className="acts">
            {aloud && !answer?.isMute && (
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
            )}
            {answer?.changed && (
              <button type="button" className="quiet" onClick={() => void undo()}>
                Undo
              </button>
            )}
          </div>
        )}
      </div>
      {canTalk && (
        <form
          className="line"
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
            placeholder={hintFor(day)}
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

const NOON = 12 * 60;
/** Something of this very day that may move, so that it is worth saying. */
function hintFor(day: Day): string {
  const thing = day.things.find(
    ({ state, firm, start }) => state === "on" && start >= NOON && !firm.includes("time"),
  );
  return thing ? `Can ${nameThing(thing)} be later?` : "Can I be home by 5?";
}
