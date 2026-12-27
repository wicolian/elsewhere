// The game with Dad. You drag, he looks at it with his own weekend, and says what he thinks. On a wide screen his weekend stands
// next to yours. On a phone there is one board, and for as long as he explains himself you see it with his eyes.
import { useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { api } from "../../../convex/_generated/api";
import { at, DAY, FIVE } from "../../../convex/weekend/fit";
import type { Tell } from "../../live/problem";
import { useVoice } from "../../live/speech/useVoice";
import { visitor } from "../../live/visitor";
import { isCalm } from "../day/films";
import { NEXT } from "../home/pitch";
import { Board, type Toy } from "./Board";
import { Dad, DADS_FACE, lineOf } from "./Dad";
import { goTalk, Say, SING, type Saying } from "./Say";
import { SendToy } from "./SendToy";
import { useShow } from "./Show";
import { overThere, sceneOf, useDad, useNews, useSource, useTrying, type Scene } from "./look";
import { MORE } from "../../../convex/weekend/lines";
import { sayLine, usePress, type Side, type Thing, type ThingId } from "./side";
import { Untouched } from "./Untouched";
import { brings, settled, whatIf, yours } from "./words";

/** As long as his answer can take from the server to the page. */
const ANSWER_MS = 1500;
/** Where everybody has the idea to put dinner first. */
const CHOIR = at(1, 19);

export function Alone({ mia, dad, isReady, isSmall, isForFriend, tell }: Props) {
  const seen = mia.seen!,
    his = dad.seen!;
  const idea = seen.ifs.find(({ by }) => by === "mia") ?? null,
    hisIdea = his.ifs.find(({ id }) => id === idea?.id) ?? null;
  const { trying, isHeld, holding } = useTrying(mia, idea, tell);
  const news = useNews(seen);
  const { isBusy, press } = usePress(tell);
  const mine = sceneOf(seen, idea, trying, news?.id ?? null);
  const theirs = sceneOf(his, hisIdea, isSmall ? trying : overThere(dad.hand), news?.id ?? null);
  const { line, n: turn, words, next } = useDad(his, hisIdea, trying, isHeld);
  // What he is gets a clip of its own, once there is one.
  const said = words === MORE.toy.says ? lineOf("toy") : { line, words };
  const source = useSource(mine);

  // While he says that he can't, you see why.
  const [isHis, look] = useState(false);
  const isAboutChoir = words === null ? line === "choir" || line === "again" : /choir/i.test(words);
  useEffect(() => look(isAboutChoir), [isAboutChoir, turn]);
  // The same when he gives up something of his own for this.
  const hasGiven = theirs.toys.some((one) => one.isPrivate && one.off);
  const isWithHisEyes = isSmall && (isHis || hasGiven) && mine.isIf;
  // Next to yours stands his weekend, without what he has not told you.
  const hasTold = his.refused > 0 || hasGiven || isAboutChoir;
  // Once the cake itself is in your hand, where Jo has put it is old news.
  const isCakeMoved = mine.moved.some(({ by }) => by);
  const came = useMeanwhile(news, mine.isIf),
    cake = isCakeMoved ? null : came;

  const own = mine.inWay.find((one) => one.isPrivate) ?? null;
  const isYes = !!idea?.yes.other && !trying;
  const isFine = isYes || (line === "works" && mine.isIf && !isHeld);
  // He says yes a moment before the server knows it. A tap in between waits for that moment, and is not lost.
  const [tapped, tap] = useState<"real" | "end" | null>(null);
  useEffect(() => {
    if (!tapped) return;
    if (isHeld || !mine.isIf) return tap(null);
    if (!idea || trying || (tapped === "real" && !isYes)) return;
    tap(null);
    void press(() => (tapped === "real" ? mia.act.yes(idea, !!own) : mia.act.end(idea)));
  });
  const isReal = !mine.isIf && seen.last?.state === "real";
  const isTaking = mine.isIf && !isHeld && (line === "choir" || line === "again") && !isYes;
  const dinner = seen.now.find(({ toy }) => toy === "food");
  const isUntouched = !mine.isIf && !seen.last && dinner && dinner.at < DAY;
  const { step, stop } = useShow({
    isRipe: isReady && !!isUntouched && !his.said && Math.max(seen.phones, his.phones) < 2,
    canSee: () => isInSight(".weekend-toy.wag"),
  });

  const board = {
    isIf: mine.isIf,
    ghosts: mine.ghosts,
    source,
    carrier: line === "choir" || line === "again" || line === "moved" ? DADS_FACE : undefined,
    holding,
    wag: isUntouched && step !== "plays" ? { thing: dinner.id, isOnce: step === "waits" } : null,
    shows: step === "plays" && dinner ? { thing: dinner.id, at: CHOIR, onDone: stop } : null,
  };
  const voice = useVoice(),
    canTalk = useQuery(api.weekend.chat.on);
  // The server is done a moment before his answer is on the page. He thinks until it is, so what he said before never comes back.
  const [asked, wait] = useState<number | null>(null);
  const late = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ask = (is: boolean) => {
    clearTimeout(late.current);
    if (is) wait(turn);
    else late.current = setTimeout(() => wait(null), ANSWER_MS);
  };
  const isAsked = asked === turn;
  // He has put it at five himself, for choir. That is when they can talk him out of it, and for as long as it stands there.
  const isAtFive = isYes && dinnerIsAtFive(mine);
  const isHisOffer =
    useSince(isAtFive && words === null && ["choir", "again", "moved"].includes(line), isAtFive) && isAtFive;
  const canBargain = isHisOffer && canTalk !== false;
  // The first time that comes before anything else. Whoever has talked to him, or has shown him the same again, knows.
  const hasTalked = useHasTalked(his);
  const isBargain = canBargain && !hasTalked && his.refused < 2;
  const saying = useRef<Saying>(null);
  const [isLoud, setLoud] = useState(false);
  // He says goodbye first, and then the story goes on: his phone rings. Whoever talks to him has him back.
  const isRinging = useAfter(isReal && words === null && !isAsked, GOODBYE_MS);
  // What he answers stands above what you typed, on a small phone perhaps out of sight.
  const isAnswer = words !== null && isSmall;
  const isAfar = useRef(false);
  useEffect(() => {
    if (isAnswer && !isAfar.current)
      document
        .querySelector(".dad")
        ?.scrollIntoView({ block: "nearest", behavior: isCalm() ? "auto" : "smooth" });
  }, [isAnswer, turn]);
  const film = (
    <Dad
      {...(isRinging ? { ...lineOf("phone"), rings: true, isUnasked: true } : said)}
      {...{ next, voice, isAsked, isLoud, setLoud }}
      n={isRinging ? turn + 0.5 : turn}
      lean={trying ? atOfDay(trying.at) : 0}
      aloud={(n) => (isRinging ? sayLine("phone", visitor()) : dad.act.aloud(n))}
      talk={canTalk === false || isRinging ? undefined : goTalk}
    />
  );
  const say = canTalk !== false && (
    <Say
      ref={saying}
      {...{ voice, ask, isReady }}
      hasChoir={hasTold && !hasGiven}
      isOver={isReal}
      isSingAbove={canBargain}
      send={(text, from) => {
        isAfar.current = from;
        return mia.act.tell(text);
      }}
    />
  );
  return (
    <>
      <div className={"weekend-pair" + (isRinging ? " rings" : "")}>
        <section className="weekend-phone" aria-label="Your weekend">
          {isSmall && film}
          <div className="weekend-says" aria-live="polite">
            <h2>
              {isHisOffer
                ? "Dad moved it to five."
                : mine.isIf
                  ? whatIf(mine.moved, seen.now)
                  : seen.last?.moved.length
                    ? settled(seen.last)
                    : dinner && dinner.at < DAY
                      ? "Drag dinner to Sunday."
                      : "Drag anything somewhere else."}
            </h2>
            <Under
              scene={mine}
              own={own?.name ?? null}
              news={isCakeMoved ? null : news}
              cake={cake}
              isReal={isReal}
              isHis={isWithHisEyes}
              isFine={isFine}
              offer={isHisOffer ? (canBargain ? "open" : "said") : null}
              hasSecret={!hasTold && !!dinner && dinner.at < DAY}
              skipped={(isReal && seen.last?.skipped[0]) || null}
            />
            {canBargain && (
              <button
                type="button"
                className={isBargain ? "go" : "secondary"}
                disabled={isAsked}
                onClick={() => saying.current?.say(SING)}
              >
                {SING}
              </button>
            )}
          </div>
          <Board
            {...board}
            label={isWithHisEyes ? "Dad’s weekend" : "Your weekend"}
            toys={isSmall ? throughOneOf(mine, theirs, isWithHisEyes) : mine.toys}
            hand={mia.hand}
          />
          <div className="weekend-does">
            {isFine && own ? (
              // Dad can, and she can't. He does not know of that, so it is up to her.
              <>
                <button
                  type="button"
                  className="go"
                  disabled={isBusy || !idea}
                  onClick={() => idea && press(() => mia.act.way(idea))}
                >
                  Find me a way
                </button>
                <button type="button" className="quiet" disabled={isBusy} onClick={() => tap("real")}>
                  Skip it
                </button>
                <button type="button" className="quiet" disabled={isBusy} onClick={() => tap("end")}>
                  Never mind
                </button>
              </>
            ) : isFine ? (
              <>
                <button
                  type="button"
                  className={isBargain ? "secondary wide" : "go"}
                  disabled={isBusy}
                  onClick={() => tap("real")}
                >
                  Make it real
                </button>
                <button type="button" className="quiet" disabled={isBusy} onClick={() => tap("end")}>
                  Never mind
                </button>
              </>
            ) : mine.isIf && !isHeld ? (
              <>
                <button
                  type="button"
                  className={isTaking ? "secondary wide" : "go"}
                  disabled={isBusy || isTaking || !idea}
                  onClick={() => idea && press(() => mia.act.way(idea))}
                >
                  {isTaking ? "Dad has an idea" : "Find me a way"}
                </button>
                {!isTaking && (
                  <button type="button" className="quiet" disabled={isBusy} onClick={() => tap("end")}>
                    Never mind
                  </button>
                )}
              </>
            ) : isReal ? (
              <>
                {/* Whoever picks up is in the middle of a workday next, as his mother. */}
                {isRinging && (
                  <p className="calls" role="status">
                    They want you, Mia. Leo is your son.
                  </p>
                )}
                {isRinging || words !== null ? (
                  <Link className="go" href={NEXT.href} onClick={NEXT.onClick}>
                    {NEXT.says}
                  </Link>
                ) : (
                  <p />
                )}
                {seen.last!.canUndo && (
                  <button
                    type="button"
                    className="quiet"
                    disabled={isBusy}
                    onClick={() => press(() => mia.act.undo(seen.last!.id))}
                  >
                    Undo
                  </button>
                )}
              </>
            ) : mine.isIf ? (
              <p>Let go, and Dad sees it.</p>
            ) : (
              <Untouched />
            )}
          </div>
          {isSmall && say}
        </section>
        {!isSmall && (
          <section className="weekend-phone dads" aria-label="Dad’s weekend">
            {film}
            <Board
              {...board}
              label="Dad’s weekend"
              toys={theirs.toys.map((one) => (one.isPrivate && !hasTold ? { ...one, isHidden: true } : one))}
              isIf={theirs.isIf}
              ghosts={theirs.ghosts}
              hand={dad.hand}
              wag={null}
              shows={null}
            />
            {say}
            <div className="weekend-does">
              <p>
                {hasTold
                  ? "Dad’s weekend. Your own side never shows his choir."
                  : "Dad’s weekend, as far as you know it."}
              </p>
            </div>
          </section>
        )}
      </div>
      {canTalk !== false && (
        <SendToy
          seat={mia.seat}
          isHeld={isHeld}
          ready={() => voice.ready()}
          tell={(words) => saying.current?.say(words, true)}
          dad={{ words, turn }}
          isForFriend={isForFriend}
        />
      )}
    </>
  );
}
type Props = {
  mia: Side;
  dad: Side;
  isReady: boolean;
  isSmall: boolean;
  /** They pressed "Send a toy to a friend". */
  isForFriend: boolean;
  tell: Tell;
};

/** One line under the question. What Dad thinks is his to say, so it is only about you. */
type About = {
  scene: Scene;
  own: string | null;
  news: Thing | null;
  cake: Thing | null;
  isReal: boolean;
  isHis: boolean;
  /** Dad can. */
  isFine: boolean;
  /** Dad has put it at five for his choir. `open`: they can talk to him about it. */
  offer: "open" | "said" | null;
  /** Dad has not told her of his choir. */
  hasSecret: boolean;
  /** What she gave up for it. */
  skipped: string | null;
};
function Under({ scene, own, news, cake, isReal, isHis, isFine, offer, hasSecret, skipped }: About) {
  if (offer && !news)
    return <p className="news">His secret is choir at seven.{offer === "open" && " Talk him out of it."}</p>;
  if (isHis) return <p className="news">You see Dad’s weekend now.</p>;
  // Before any news: it is what stands in her way.
  if (own)
    return (
      <p className="bad">
        {isFine ? "Dad can, but you" : "You"} have {yours(own)} then.
      </p>
    );
  if (cake) return <p className="news">{brings(cake, "mia")}</p>;
  if (news) return <p className="news">{brings(news, "mia")}</p>;
  if (isReal)
    return <p>{skipped ? `Your ${skipped.toLowerCase()} is off.` : "It is on Dad’s weekend, too."}</p>;
  if (scene.isIf) return <p>Nothing has changed yet.</p>;
  return <p>You are Mia. {hasSecret ? "Dad has a secret about Sunday." : "See what Dad says."}</p>;
}

/** Long enough for "See you at dinner!". */
const GOODBYE_MS = 2600;
function useAfter(is: boolean, ms: number): boolean {
  const [isDue, set] = useState(false);
  useEffect(() => {
    if (!is) return set(false);
    const timer = setTimeout(() => set(true), ms);
    return () => clearTimeout(timer);
  }, [is, ms]);
  return is && isDue;
}

/** Once it was so, it is so until `lasts` ends. */
function useSince(is: boolean, lasts: boolean): boolean {
  const [was, set] = useState(false);
  useEffect(() => set((was) => is || (was && lasts)), [is, lasts]);
  return is || was;
}

/** Whether they have said anything to him in this weekend. A new one begins without a word from him. */
function useHasTalked({ said }: Side["seen"] & object): boolean {
  const [has, set] = useState(false);
  useEffect(() => {
    if (!said) set(false);
    else if (said.words) set(true);
  }, [said]);
  return has;
}

/** What came while you were still thinking. It is said until that is over, because it is easy to miss. */
function useMeanwhile(news: Thing | null, isIf: boolean): Thing | null {
  const [came, set] = useState<Thing | null>(null);
  useEffect(() => {
    if (!isIf) set(null);
    else if (news) set(news);
  }, [news, isIf]);
  return came;
}

/** One board for two people: what they share stands still, and what only one of them has comes and goes. */
function throughOneOf(mine: Scene, theirs: Scene, isTheirs: boolean): Toy[] {
  const [front, back] = isTheirs ? [theirs, mine] : [mine, theirs];
  const shown = new Set<ThingId>(front.toys.map(({ id }) => id));
  return [
    ...front.toys,
    ...back.toys.filter(({ id }) => !shown.has(id)).map((one) => ({ ...one, isHidden: true })),
  ].sort((a, b) => (a.id < b.id ? -1 : 1));
}

const dinnerIsAtFive = ({ moved: [one, ...more] }: Scene) =>
  one?.toy === "food" && one.at === FIVE && !more.length;

/** All of the board it stands on: they have to see where the hand takes it. */
const isInSight = (what: string) => {
  const board = document.querySelector(what)?.closest(".weekend-board")?.getBoundingClientRect();
  return !!board && board.top >= 0 && board.bottom <= innerHeight;
};

const atOfDay = (at: number) => ((at % DAY) / 60 - 15) / 6;
