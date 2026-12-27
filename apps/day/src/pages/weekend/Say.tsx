// Say something to Dad, in your own words, typed or spoken. He answers, and does what he says.
import { useQuery } from "convex/react";
import { useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { sentence } from "../../live/problem";
import type { Voice } from "../../live/speech/useVoice";
import { Mic } from "../../ui/Mic";
import { Notice } from "../../ui/Notice";
import { isCalm } from "../day/films";

const LONGEST = 200;
const FIELD = "to-dad";
const SING = "You can sing for us!";
const CHIP = "to-dad-sing";
export const goTalk = () => document.getElementById(FIELD)?.focus();
/** The same as a tap on it, from where Dad is. */
export const goSing = () => document.getElementById(CHIP)?.click();

type Props = {
  voice: Voice;
  /** He is thinking about something you said. */
  ask(is: boolean): void;
  isReady: boolean;
  /** He has told you of his choir. */
  hasChoir: boolean;
  /** It is settled. */
  isOver: boolean;
  /** Dad has just put dinner at five, and there is something to say to that. */
  isTheirTurn: boolean;
  send(text: string): Promise<unknown>;
};
export function Say({ voice, ask, isReady, hasChoir, isOver, isTheirTurn, send }: Props) {
  const hasMic = useQuery(api.voice.on);
  const [text, write] = useState("");
  const [isOut, set] = useState(false);
  const [problem, tell] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  const say = async (words: string) => {
    const said = words.trim();
    if (!said || isOut || !isReady) return;
    write(said);
    set(true);
    ask(true);
    field.current?.blur();
    document
      .querySelector(".dad-face")
      ?.scrollIntoView({ block: "nearest", behavior: isCalm() ? "auto" : "smooth" });
    try {
      await send(said);
      write("");
    } catch (error) {
      tell(sentence(error));
    } finally {
      set(false);
      ask(false);
    }
  };
  const ideas = isOver
    ? ["What are you cooking?"]
    : isTheirTurn
      ? [SING, "Skip choir, just once?"]
      : hasChoir
        ? ["Skip choir, just once?", SING]
        : ["What suits you?", "Lunch after football?"];
  return (
    <form
      className="weekend-say"
      aria-label="Talk to Dad"
      onSubmit={(event) => {
        event.preventDefault();
        voice.ready();
        void say(text);
      }}
    >
      <div className="weekend-field">
        <input
          ref={field}
          id={FIELD}
          value={text}
          onChange={(event) => write(event.target.value)}
          aria-label="Say something to Dad"
          placeholder="Or just talk to Dad"
          maxLength={LONGEST}
          readOnly={isOut}
          enterKeyHint="send"
        />
        {hasMic && !text && (
          <Mic
            heard={write}
            said={(words) => void say(words)}
            begin={() => voice.ready()}
            tell={tell}
            disabled={isOut || !isReady}
          />
        )}
        {text && (
          <button type="submit" className="go small" disabled={isOut || !isReady}>
            Say it
          </button>
        )}
      </div>
      <div className="weekend-ideas">
        {ideas.map((one) => (
          <button
            key={one}
            type="button"
            id={one === SING ? CHIP : undefined}
            className={isTheirTurn && one === SING ? "next" : undefined}
            disabled={isOut || !isReady}
            onClick={() => {
              voice.ready();
              void say(one);
            }}
          >
            {one}
          </button>
        ))}
      </div>
      <Notice says={problem} close={() => tell(null)} />
    </form>
  );
}
