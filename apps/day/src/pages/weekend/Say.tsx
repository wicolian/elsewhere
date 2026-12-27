// Say something to Dad, in your own words, typed or spoken. He answers, and does what he says.
import { useQuery } from "convex/react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { api } from "../../../convex/_generated/api";
import { sentence } from "../../live/problem";
import type { Voice } from "../../live/speech/useVoice";
import { Mic } from "../../ui/Mic";
import { Notice } from "../../ui/Notice";
import { isCalm } from "../day/films";

const LONGEST = 200;
const FIELD = "to-dad";
/** What changes his mind about choir. */
export const SING = "You can sing for us!";
export const goTalk = () => document.getElementById(FIELD)?.focus();
/**
 * Says it from somewhere else on the page. It belongs in a tap, because he answers out loud. `isAfar`: whoever says it stays
 * where they are, and reads his answer there.
 */
export type Saying = { say(words: string, isAfar?: boolean): void };

type Props = {
  ref?: Ref<Saying>;
  voice: Voice;
  /** He is thinking about something you said. */
  ask(is: boolean): void;
  isReady: boolean;
  /** He has told you of his choir. */
  hasChoir: boolean;
  /** It is settled. */
  isOver: boolean;
  /** `SING` stands above the weekend already. */
  isSingAbove: boolean;
  send(text: string, isAfar: boolean): Promise<unknown>;
};
export function Say({ ref, voice, ask, isReady, hasChoir, isOver, isSingAbove, send }: Props) {
  const hasMic = useQuery(api.voice.on);
  const [text, write] = useState("");
  const [isOut, set] = useState(false);
  const [problem, tell] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const waiting = useRef<() => void>(undefined);
  /** Said from somewhere else while he was still thinking. He hears it next. */
  const [after, keep] = useState<{ words: string; isAfar: boolean } | null>(null);
  const latest = useRef(send);
  latest.current = send;
  useEffect(() => {
    if (isReady) waiting.current?.();
  }, [isReady]);

  const say = async (words: string, isAfar = false) => {
    const said = words.trim();
    if (!said) return;
    if (isOut) return keep({ words: said, isAfar });
    if (!isAfar) write(said);
    set(true);
    ask(true);
    if (!isAfar) {
      field.current?.blur();
      document
        .querySelector(".dad-face")
        ?.scrollIntoView({ block: "nearest", behavior: isCalm() ? "auto" : "smooth" });
    }
    try {
      // Somebody is faster than their weekend. He hears it as soon as he is there.
      if (!isReady) await new Promise<void>((there) => (waiting.current = there));
      await latest.current(said, isAfar);
      if (!isAfar) write("");
    } catch (error) {
      tell(sentence(error));
    } finally {
      set(false);
      ask(false);
    }
  };
  useEffect(() => {
    if (isOut || !after) return;
    keep(null);
    void say(after.words, after.isAfar);
  }, [isOut, after]);
  const ideas = isOver
    ? ["What are you cooking?"]
    : hasChoir
      ? ["Skip choir, just once?", ...(isSingAbove ? [] : [SING])]
      : ["What suits you?", "Lunch after football?"];
  const tap = (words: string, isAfar?: boolean) => {
    voice.ready();
    void say(words, isAfar);
  };
  useImperativeHandle(ref, () => ({ say: tap }));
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
            disabled={isOut}
          />
        )}
        {text && (
          <button type="submit" className="go small" disabled={isOut}>
            Say it
          </button>
        )}
      </div>
      <div className="weekend-ideas">
        {ideas.map((one) => (
          <button key={one} type="button" disabled={isOut} onClick={() => tap(one)}>
            {one}
          </button>
        ))}
      </div>
      <Notice says={problem} close={() => tell(null)} />
    </form>
  );
}
