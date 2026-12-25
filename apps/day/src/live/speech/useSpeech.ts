import { useAction } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { sentence } from "../problem";
import { visitor } from "../visitor";
import { listen, type Listening } from "./listen";

type Speech = { on: boolean; start(): Promise<void>; stop(): void };

/** Speak instead of typing. `heard` gets everything said since `start`, again and again, while you speak. */
export function useSpeech(heard: (text: string) => void, tell: (problem: string) => void): Speech {
  const token = useAction(api.voice.token);
  const [on, setOn] = useState(false);
  const listening = useRef<Listening | null>(null);
  const latest = useRef(heard);
  latest.current = heard;
  useEffect(() => () => listening.current?.stop(), []);

  return {
    on,
    async start() {
      setOn(true);
      try {
        // Ask for the microphone first: a token only lives for a minute, and people take their time over that question.
        const microphone = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
        const given = await token({ visitor: visitor() });
        listening.current = await listen(microphone, {
          token: given.token,
          heard: (text) => latest.current(text),
          ended(problem) {
            setOn(false);
            if (problem) tell(problem);
          },
        });
      } catch (error) {
        setOn(false);
        const refused = error instanceof DOMException && error.name === "NotAllowedError";
        tell(
          refused
            ? "Your browser keeps the microphone off for this site. Type your day instead."
            : sentence(error),
        );
      }
    },
    stop: () => listening.current?.stop(),
  };
}
