// Your own weekend: you are Mia, and Dad answers, or you are both of them. It stands there from the first frame, and can be
// touched as soon as the server has it.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DAY, START } from "../../../convex/weekend/fit";
import { orTell } from "../../live/problem";
import { visitor } from "../../live/visitor";
import { Notice } from "../../ui/Notice";
import { isCalm } from "../day/films";
import { GAME } from "../home/pitch";
import { Alone } from "./Alone";
import { Calm } from "./Calm";
import { Lend } from "./Lend";
import { Pair } from "./Pair";
import { useIsCutOff, useOtherTab, useOwnWeekend, type Seen, type Side, type ThingId } from "./side";
import "./weekend.css";

const SMALL = "(max-width: 859px)";
function useIsSmall() {
  const [is, set] = useState(() => matchMedia(SMALL).matches);
  useEffect(() => {
    const query = matchMedia(SMALL),
      look = () => set(query.matches);
    query.addEventListener("change", look);
    return () => query.removeEventListener("change", look);
  }, []);
  return is;
}

/** The weekend that everybody starts with, before the server has said so. */
const early = (me: Seen["me"]) =>
  ({
    seen: {
      ...{ me, dad: "played", said: null, refused: 0, phones: 1, ifs: [], last: null },
      now: START.filter(({ who }) => who.includes(me)).map(({ name, toy, at, minutes, who }) => ({
        ...{ id: name as ThingId, name, toy, at, minutes, off: false, by: null },
        isPrivate: who.length === 1,
      })),
    },
    hand: null,
  }) as unknown as Side;
const EARLY = { mia: early("mia"), dad: early("dad") };

/** The buttons are below the phones, and what they change is above. */
const toTop = () => scrollTo({ top: 0, behavior: isCalm() ? "auto" : "smooth" });

/** `shut` stands there when no weekend can be opened. */
export function Own({ shut }: { shut?: ReactNode }) {
  const [notice, tell] = useState<string | null>(null);
  const isCutOff = useIsCutOff();
  const { mia, dad, problem, retry } = useOwnWeekend(visitor());
  const isSmall = useIsSmall();
  const hasOther = useOtherTab();
  const showDad = useMiaShowsDad(mia);
  if (problem)
    return (
      shut ?? (
        <Calm says={problem}>
          <button type="button" className="go" onClick={retry}>
            Try again
          </button>
        </Calm>
      )
    );
  const isReady = !!mia.seen && !!dad.seen;
  const isPlayed = !isReady || (mia.seen!.dad === "played" && dad.seen!.dad === "played");
  const isLent = isReady && dad.seen!.phones > 1;
  const beDad = () =>
    orTell(tell, async () => {
      // You begin on his phone, and the weekend begins again: a finished one has nothing left to answer.
      history.pushState({ side: "dad" }, "");
      await dad.act.play("person");
      await mia.act.again();
      showDad();
      toTop();
    });
  const letHim = () => orTell(tell, () => dad.act.play("played")).then(toTop);
  const again = () =>
    orTell(tell, async () => {
      if (!isLent) await dad.act.play("played");
      await mia.act.again();
    }).then(toTop);
  return (
    <>
      <h1>{GAME.title}</h1>
      <p className="weekend-lead">
        {isPlayed || isLent ? GAME.lead : "You are Dad now. Mia can’t see your choir."}
      </p>
      {isPlayed ? (
        <Alone {...(isReady ? { mia, dad } : EARLY)} isReady={isReady} isSmall={isSmall} tell={tell} />
      ) : (
        <Pair mia={mia} dad={dad} isSmall={isSmall} tell={tell} />
      )}
      <section className="weekend-next" aria-label="With somebody else">
        {isReady && (
          <>
            <Lend dad={dad} isPlayed={isPlayed} tell={tell} />
            <div className="weekend-small">
              {isPlayed ? (
                <button type="button" className="quiet" onClick={() => void beDad()}>
                  Be Dad yourself
                </button>
              ) : (
                <button type="button" className="quiet" onClick={() => void letHim()}>
                  Let Dad answer himself
                </button>
              )}
              <button type="button" className="quiet" onClick={() => void again()}>
                Start over
              </button>
            </div>
          </>
        )}
        <p>
          {hasOther && "This weekend is open in another tab, too. Both show the same. "}
          Everybody here is made up. Dad’s face and voice were made once, with Hedra.
        </p>
      </section>
      <CutOff is={isCutOff} />
      <Notice says={notice} close={() => tell(null)} />
    </>
  );
}

export const CutOff = ({ is }: { is: boolean }) =>
  is && (
    <p className="weekend-cut" role="status">
      No connection. Nothing is lost, it goes on when you are back.
    </p>
  );

const CHOIR = DAY + 19 * 60;
/** Whoever is Dad now needs somebody who asks him. So Mia has the same idea that everybody has first. */
function useMiaShowsDad({ seen, act }: Side) {
  const [step, go] = useState<"no" | "moves" | "shows">("no");
  const isBusy = useRef(false);
  useEffect(() => {
    if (step === "no" || isBusy.current || !seen || seen.dad !== "person") return;
    const idea = seen.ifs.find(({ by }) => by === "mia"),
      dinner = seen.now.find(({ toy }) => toy === "food");
    const next =
      step === "shows"
        ? idea?.state === "draft" && (() => act.show(idea, false))
        : !idea && !seen.last && dinner && dinner.at < DAY && (() => act.move(null, dinner.id, CHOIR));
    if (!next) return;
    isBusy.current = true;
    void next()
      .then(
        () => go(step === "moves" ? "shows" : "no"),
        // Then they show him something themselves.
        () => go("no"),
      )
      .finally(() => (isBusy.current = false));
  });
  return () => go("moves");
}
