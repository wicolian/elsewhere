import { useAction } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { sentence } from "../problem";
import { visitor } from "../visitor";
import { listen, type Listening } from "./listen";

type Speech = { on: boolean; start(): Promise<void>; stop(): void };

/**
 * Speak instead of typing. `heard` gets everything said since `start`, again and again, while you speak. With `said` it is
 * over after one sentence or when you stop it, and `said` gets that sentence, once.
 */
export function useSpeech(
  heard: (text: string) => void,
  tell: (problem: string) => void,
  said?: (text: string) => void,
): Speech {
  const token = useAction(api.voice.token);
  const [on, setOn] = useState(false);
  const listening = useRef<Listening | null>(null);
  const latest = useRef({ heard, said });
  latest.current = { heard, said };
  useEffect(() => () => listening.current?.stop(), []);

  return {
    on,
    async start() {
      setOn(true);
      try {
        // Ask for the microphone first: a token only lives for a minute, and people take their time over that question.
        const microphone = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
        const given = await token({ visitor: visitor() });
        let words = "";
        let isSaid = false;
        const say = () => {
          if (isSaid || !words || !latest.current.said) return;
          isSaid = true;
          latest.current.said(words);
        };
        listening.current = await listen(microphone, {
          token: given.token,
          heard(text) {
            if (isSaid) return;
            words = text;
            latest.current.heard(text);
          },
          paused() {
            if (!latest.current.said) return;
            say();
            listening.current?.stop();
          },
          ended(problem) {
            setOn(false);
            if (problem) tell(problem);
            else say();
          },
        });
      } catch (error) {
        setOn(false);
        const refused = error instanceof DOMException && error.name === "NotAllowedError";
        tell(
          refused ? "Your browser keeps the microphone off for this site. Type it instead." : sentence(error),
        );
      }
    },
    stop: () => listening.current?.stop(),
  };
}
