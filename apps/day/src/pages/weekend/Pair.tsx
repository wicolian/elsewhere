// Both phones on one screen, for whoever wants to be Dad, too. On a phone you turn from one to the other, and the back button
// turns back.
import { useEffect, useRef, useState } from "react";
import type { Tell } from "../../live/problem";
import { NEXT } from "../home/pitch";
import { Face } from "./Face";
import { Phone } from "./Phone";
import type { Side } from "./side";

type Who = "mia" | "dad";
/** Long enough to see that it was sent. */
const TURN_MS = 650;

/** `isMiaNext`: she has not shown him anything yet, and is about to. */
/** `isElsewhere`: Dad’s side is on a real phone. */
type Props = {
  mia: Side;
  dad: Side;
  isSmall: boolean;
  isMiaNext: boolean;
  isElsewhere: boolean;
  tell: Tell;
};
export function Pair({ mia, dad, isSmall, isMiaNext, isElsewhere, tell }: Props) {
  const { front, turn } = useTurn();
  const next = whoIsNext(mia, dad);
  const last = useRef(next.key);
  useEffect(() => {
    if (last.current === next.key) return;
    last.current = next.key;
    if (!next.who || !isSmall || isElsewhere) return;
    const { who } = next,
      timer = setTimeout(() => turn(who), TURN_MS);
    return () => clearTimeout(timer);
  }, [next.key]);
  // What he says yes to is his to say, and over there.
  if (isElsewhere)
    return (
      <div className="weekend-pair one">
        <Phone side={mia} isFront isApart onward={NEXT} tell={tell} />
      </div>
    );
  return (
    <>
      {isSmall && (
        <div className="weekend-turn" role="tablist" aria-label="Whose phone">
          {(["mia", "dad"] as const).map((who) => (
            <button
              key={who}
              type="button"
              role="tab"
              aria-selected={front === who}
              onClick={() => turn(who)}
            >
              <Face who={who} />
              {who === "mia" ? "Mia’s phone" : "Dad’s phone"}
              {next.who === who && front !== who && <i className="dot" aria-label="Something new" />}
            </button>
          ))}
        </div>
      )}
      <div className="weekend-pair" data-front={front}>
        {(!isSmall || front === "mia") && <Phone side={mia} isFront onward={NEXT} tell={tell} />}
        {(!isSmall || front === "dad") && (
          <Phone side={dad} isFront onward={NEXT} isTheirTurn={isMiaNext} tell={tell} />
        )}
      </div>
    </>
  );
}

/** Whose turn it is to look, and a key that changes with every turn. */
function whoIsNext(mia: Side, dad: Side): { key: string; who: Who | null } {
  const waits = (side: Side) =>
    side.seen!.ifs.find(({ state, yes }) => state === "shown" && yes.other && !yes.me);
  const [hers, his] = [waits(mia), waits(dad)];
  const idea = his ?? hers;
  return {
    key: idea ? `${his ? "dad" : "mia"} ${idea.picture}` : "",
    who: his ? "dad" : hers ? "mia" : null,
  };
}

const sideIn = (state: unknown): Who => ((state as { side?: Who } | null)?.side === "dad" ? "dad" : "mia");
function useTurn() {
  const [front, set] = useState<Who>(() => sideIn(history.state));
  useEffect(() => {
    const back = () => set(sideIn(history.state));
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);
  const turn = (who: Who) => {
    if (who === sideIn(history.state)) return set(who);
    if (who === "dad") history.pushState({ side: "dad" }, "");
    else history.back();
    set(who);
  };
  return { front, turn };
}
