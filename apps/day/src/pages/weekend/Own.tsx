// Your own weekend: you are Mia, and Dad answers, or you are both of them. It stands there from the first frame, and can be
// touched as soon as the server has it.
import { useQuery } from "convex/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { api } from "../../../convex/_generated/api";
import { DAY, START } from "../../../convex/weekend/fit";
import { orTell } from "../../live/problem";
import { visitor } from "../../live/visitor";
import { Notice } from "../../ui/Notice";
import { isCalm } from "../day/films";
import { GAME, NEXT, DINNER } from "../home/pitch";
import { Alone } from "./Alone";
import { Calls } from "./Calls";
import { Calm } from "./Calm";
import { Lend } from "./Lend";
import { Pair } from "./Pair";
import { goSend } from "./SendToy";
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
const early = (me: Seen["me"], act: object = {}) =>
  ({
    seen: {
      ...{ me, dad: "played", isDadHere: false, said: null, refused: 0, phones: 1, ifs: [], last: null },
      now: START.filter(({ who }) => who.includes(me)).map(({ name, toy, at, minutes, who }) => ({
        ...{ id: name as ThingId, name, toy, at, minutes, off: false, by: null },
        isPrivate: who.length === 1,
      })),
    },
    hand: null,
    act,
  }) as unknown as Side;
const EARLY_DAD = early("dad", { aloud: () => Promise.reject(new Error("He is not here yet.")) });

/**
 * It can be dragged before the server has it. The weekend is not changed under a finger, and what was dropped is sent as soon
 * as there is somebody to send it to.
 */
function useEarly(mia: Side, isReady: boolean) {
  const [isHeld, hold] = useState(false);
  const waiting = useRef<(() => void) | null>(null);
  const [first] = useState(() => {
    let real: Side["act"] | null = null,
      nameOf = (name: string) => name as ThingId;
    const act = {
      hold: (_: null, held: object | null) => hold(!!held),
      move: (_: null, name: string, at: number) => {
        hold(false);
        waiting.current?.();
        return new Promise<unknown>((done, fail) => {
          waiting.current = () => {
            waiting.current = null;
            if (real) real.move(null, nameOf(name), at).then(done, fail);
            else done(null);
          };
        });
      },
    };
    return {
      side: early("mia", act),
      arrive({ seen, act: now }: Side) {
        // Somebody who comes back finds what they left, and not what they dropped on the picture of a new one.
        const isNew = seen!.dad === "played" && !seen!.ifs.length && !seen!.last;
        real = isNew ? now : null;
        nameOf = (name) => seen!.now.find((one) => one.name === name)!.id;
        waiting.current?.();
      },
    };
  });
  const isIn = isReady && !isHeld;
  useEffect(() => {
    if (isIn && waiting.current) first.arrive(mia);
  });
  return { isIn, mia: isIn ? mia : first.side };
}

/** The buttons are below the phones, and what they change is above. */
const toTop = () =>
  document
    .querySelector(".weekend-title")
    ?.scrollIntoView({ block: "start", behavior: isCalm() ? "auto" : "smooth" });

/** `shut` stands there when no weekend can be opened. */
export function Own({ shut, onReady }: { shut?: ReactNode; onReady?(): void }) {
  const [, go] = useLocation();
  const [notice, tell] = useState<string | null>(null);
  const isCutOff = useIsCutOff();
  const { mia, dad, problem, retry } = useOwnWeekend(visitor());
  const isSmall = useIsSmall();
  const canFilm = useQuery(api.agents.film.on);
  const hasOther = useOtherTab();
  const { isMiaNext, showDad, wait } = useMiaShowsDad(mia, dad);
  const isReady = !!mia.seen && !!dad.seen;
  const [isForFriend, setFriend] = useState(false);
  const toFriend = () => {
    setFriend(true);
    goSend();
  };
  const first = useEarly(mia, isReady);
  useEffect(() => {
    if (isReady || problem) onReady?.();
  }, [isReady, problem]);
  // Whoever got a toy and sends one back comes here for that alone.
  useEffect(() => {
    if (isReady && canFilm && location.hash === "#toy") toFriend();
  }, [isReady, canFilm]);
  // Whoever lent a side is down at the code. The moment it is taken, the weekend is what matters.
  const phones = isReady ? dad.seen!.phones : 0;
  const before = useRef(0);
  useEffect(() => {
    // Only the first time: a phone that was away for a moment is no news.
    if (before.current === 1 && phones > 1) toTop();
    before.current = Math.max(before.current, phones);
  }, [phones]);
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
  const isPlayed = !isReady || (mia.seen!.dad === "played" && dad.seen!.dad === "played");
  /** Another phone is here that could be Dad. */
  const isLent = phones > 1,
    isElsewhere = isLent && !isPlayed && !dad.seen!.isDadHere;
  const beDad = () =>
    orTell(tell, async () => {
      // You begin on his phone, and the weekend begins again: a finished one has nothing left to answer.
      history.pushState({ side: "dad" }, "");
      await dad.act.play("person", true);
      await mia.act.again();
      showDad();
      toTop();
    });
  const handBack = () => orTell(tell, () => dad.act.play("person")).then(toTop);
  const letHim = () => orTell(tell, () => dad.act.play("played")).then(toTop);
  const again = () =>
    orTell(tell, async () => {
      // From the start means with our own Dad. Who is him is theirs to choose again.
      await dad.act.play("played");
      await mia.act.again();
    }).then(toTop);
  return (
    <>
      {isPlayed && <Calls press={() => go(NEXT.href)} />}
      <div className="weekend-title">
        {isPlayed ? <h2>{DINNER.title}</h2> : <h1>{GAME.title}</h1>}
        <p className="weekend-lead">
          {isPlayed
            ? DINNER.lead
            : isElsewhere
              ? "The other phone is Dad’s now. Show him something."
              : "You are Dad now. Mia can’t see your choir."}
        </p>
      </div>
      {isPlayed ? (
        <Alone
          {...{ isSmall, isForFriend, tell }}
          mia={first.mia}
          dad={first.isIn ? dad : EARLY_DAD}
          isReady={first.isIn}
        />
      ) : (
        <div className="weekend-both" onPointerDownCapture={wait}>
          <Pair {...{ mia, dad, isSmall, isMiaNext, isElsewhere, tell }} />
        </div>
      )}
      <section className="weekend-next" aria-label="With somebody else">
        {isReady && (
          <>
            <Lend dad={dad} isLent={isElsewhere} tell={tell} />
            <div className="weekend-small">
              {isLent && !isElsewhere && (
                <button type="button" className="quiet" onClick={() => void handBack()}>
                  Give Dad to the other phone
                </button>
              )}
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
          Everybody here is made up.{" "}
          <Link href="/made#new-lines">Seventeen Hedra films of Dad let him say something new</Link>, in an
          ElevenLabs voice.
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
/** Long enough to see where you are, and to show her something first. */
const MIA_THINKS_MS = 5000;
/** Whoever is Dad now needs somebody who asks him. So Mia has the same idea that everybody has first, when he has none. */
function useMiaShowsDad({ seen, act }: Side, dad: Side) {
  const [step, go] = useState<"no" | "thinks" | "moves" | "shows">("no");
  const [touched, touch] = useState(0);
  const isBusy = useRef(false);
  const idea = seen?.ifs.find(({ by }) => by === "mia");
  const hasBegun = !!idea || !!dad.seen?.ifs.length;
  useEffect(() => {
    if (step !== "thinks") return;
    if (hasBegun) return go("no");
    const timer = setTimeout(() => go("moves"), MIA_THINKS_MS);
    return () => clearTimeout(timer);
  }, [step, hasBegun, touched]);
  useEffect(() => {
    if ((step !== "moves" && step !== "shows") || isBusy.current || !seen || seen.dad !== "person") return;
    const dinner = seen.now.find(({ toy }) => toy === "food");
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
  return {
    isMiaNext: step !== "no",
    showDad: () => go("thinks"),
    /** A finger is on something. She lets him finish. */
    wait: () => touch(Date.now()),
  };
}
