// The game with Dad. You drag, he looks at it with his own weekend, and says what he thinks. On a wide screen his weekend stands
// next to yours. On a phone there is one board, and for as long as he explains himself you see it with his eyes.
import { useEffect, useState } from "react";
import { DAY } from "../../../convex/weekend/fit";
import type { Tell } from "../../live/problem";
import { Board, type Toy } from "./Board";
import { Dad, DADS_FACE } from "./Dad";
import { overThere, sceneOf, useDad, useNews, useSource, useTrying, type Scene } from "./look";
import { upon } from "./places";
import { usePress, type Side, type Thing, type ThingId } from "./side";
import { settled, whatIf, yours } from "./words";

export function Alone({ mia, dad, isSmall, beDad, tell }: Props) {
  const seen = mia.seen!,
    his = dad.seen!;
  const idea = seen.ifs.find(({ by }) => by === "mia") ?? null,
    hisIdea = his.ifs.find(({ id }) => id === idea?.id) ?? null;
  const { trying, isHeld, holding } = useTrying(mia, idea, tell);
  const news = useNews(seen);
  const { isBusy, press } = usePress(tell);
  const mine = sceneOf(seen, idea, trying, news?.id ?? null);
  const theirs = sceneOf(his, hisIdea, isSmall ? trying : overThere(dad.hand), news?.id ?? null);
  const { line, n: turn, next } = useDad(his, hisIdea, trying, isHeld);
  const source = useSource(mine);

  // While he says that he can't, you see why.
  const [isHis, look] = useState(false);
  useEffect(() => look(line === "choir" || line === "again"), [line, turn]);
  const isWithHisEyes = isSmall && isHis && mine.isIf;

  const own = mine.inWay.find((one) => one.isPrivate) ?? null;
  const isYes = !!idea?.yes.other && !trying;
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

  const board = {
    isIf: mine.isIf,
    ghosts: mine.ghosts,
    source,
    carrier: line === "choir" || line === "again" || line === "moved" ? DADS_FACE : undefined,
    holding,
    wag: isUntouched ? dinner.id : null,
  };
  const film = <Dad line={line} n={turn} next={next} lean={trying ? atOfDay(trying.at) : 0} />;
  return (
    <div className="weekend-pair">
      <section className="weekend-phone" aria-label="Your weekend">
        {isSmall && film}
        <div className="weekend-says" aria-live="polite">
          <h2>
            {mine.isIf
              ? whatIf(mine.moved, seen.now)
              : seen.last?.moved.length
                ? settled(seen.last)
                : dinner && dinner.at < DAY
                  ? "Drag dinner to Sunday."
                  : "Drag anything somewhere else."}
          </h2>
          <Under scene={mine} own={own?.name ?? null} news={news} isReal={isReal} />
        </div>
        <Board
          {...board}
          label={isWithHisEyes ? "Dad’s weekend" : "Your weekend"}
          toys={isSmall ? throughOneOf(mine, theirs, isWithHisEyes) : mine.toys}
          hand={mia.hand}
        />
        <div className="weekend-does">
          {isYes || (line === "works" && mine.isIf && !isHeld) ? (
            <>
              <button type="button" className="go" disabled={isBusy} onClick={() => tap("real")}>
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
              <button type="button" className="go" onClick={beDad}>
                Now be Dad yourself
              </button>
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
          ) : (
            <p>{mine.isIf ? "Let go, and Dad sees it." : "A made-up weekend. Nothing is sent."}</p>
          )}
        </div>
      </section>
      {!isSmall && (
        <section className="weekend-phone dads" aria-label="Dad’s weekend">
          {film}
          <Board
            {...board}
            label="Dad’s weekend"
            toys={theirs.toys}
            isIf={theirs.isIf}
            ghosts={theirs.ghosts}
            hand={dad.hand}
            wag={null}
          />
        </section>
      )}
    </div>
  );
}
type Props = { mia: Side; dad: Side; isSmall: boolean; beDad(): void; tell: Tell };

/** One line under the question. What Dad thinks is his to say, so it is only about you. */
function Under({
  scene,
  own,
  news,
  isReal,
}: {
  scene: Scene;
  own: string | null;
  news: Thing | null;
  isReal: boolean;
}) {
  if (news)
    return (
      <p className="news">
        Jo just added {yours(news.name)} {upon(news.at)}.
      </p>
    );
  if (own) return <p className="bad">You have {yours(own)} then. It would be off.</p>;
  if (isReal) return <p>For everybody, in one step.</p>;
  return <p>{scene.isIf ? "Nothing has changed yet." : "Then see what Dad says."}</p>;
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

const atOfDay = (at: number) => ((at % DAY) / 60 - 15) / 6;
