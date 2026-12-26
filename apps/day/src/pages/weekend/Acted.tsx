// Somebody is Dad on a phone of their own. Whatever they tap there, the toy says on both screens, with his face and his voice.
import { useRef, useState } from "react";
import { DAY } from "../../../convex/weekend/fit";
import type { Line, More } from "../../../convex/weekend/lines";
import { MORE } from "../../../convex/weekend/lines";
import { useVoice } from "../../live/speech/useVoice";
import { visitor } from "../../live/visitor";
import { Dad, lineOf } from "./Dad";
import type { Scene } from "./look";
import { sayLine, type Idea, type Seen } from "./side";

type Props = { seen: Seen; idea: Idea | null; scene: Scene };
export function Acted({ seen, idea, scene }: Props) {
  const says = whatHeSays(seen, idea, scene);
  const voice = useVoice(),
    [isLoud, setLoud] = useState(false);
  // The same words about something else are said again.
  const key = `${says} ${idea?.picture ?? seen.last?.id}`,
    turn = useRef({ key, n: 0 });
  if (turn.current.key !== key) turn.current = { key, n: turn.current.n + 1 };
  return (
    <Dad
      {...(isMore(says) ? lineOf(says) : { line: says, words: null })}
      {...{ n: turn.current.n, next: null, lean: 0, voice, isAsked: false, isLoud, setLoud }}
      isUnasked
      aloud={() =>
        isMore(says) ? sayLine(says, visitor()) : Promise.reject(new Error("It is in the clip."))
      }
    />
  );
}
const isMore = (line: Line | More): line is More => line in MORE;

/** Sunday at five: what he says when he has put dinner there. */
const FIVE = DAY + 17 * 60;
/** Only what his own screen or hers says already. What he has on Sunday is on his alone. */
function whatHeSays({ me, last }: Seen, idea: Idea | null, scene: Scene): Line | More {
  if (!idea) {
    if (scene.isIf || !last) return "hello";
    if (last.state === "real") return last.moved.some(({ name }) => name === "Dinner") ? "done" : "works";
    return last.state === "same" || last.state === "over" ? "hello" : "back";
  }
  const isHis = me === "dad",
    isYes = isHis ? idea.yes.me : idea.yes.other;
  if (isYes) {
    // He has put it somewhere himself, and waits for her.
    const [one, ...more] = scene.moved;
    return one?.name === "Dinner" && !more.length && one.at === FIVE ? "moved" : "about";
  }
  if (idea.state === "draft") return idea.by === "dad" ? "look" : "hello";
  if (isHis) {
    const [clash] = scene.inWay;
    if (clash) return clash.name === "Choir" ? "choir" : "clash";
    return "look";
  }
  return idea.busy ? "clash" : idea.opened ? "look" : "hello";
}
