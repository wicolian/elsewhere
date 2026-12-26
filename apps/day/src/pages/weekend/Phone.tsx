// One phone in somebody's hand. It knows one side of the weekend, and it works the same on this screen and on a real phone.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { NAMES } from "../../../convex/weekend/fit";
import type { Tell } from "../../live/problem";
import { Acted } from "./Acted";
import { Board } from "./Board";
import { Face, FACES } from "./Face";
import { overThere, sceneOf, useNews, useSource, useTrying, type Scene } from "./look";
import { hour, onAt, upon } from "./places";
import { usePress, type Idea, type Seen, type Side } from "./side";
import { brings, howItEnded, inside, upper, whatIf, yours } from "./words";

/** Where to go once this weekend is settled. */
export type Onward = { href: string; says: string; onClick?: () => void };
type Props = {
  side: Side;
  isFront: boolean;
  onward: Onward;
  /** The other one is about to show something. */
  isTheirTurn?: boolean;
  /** Somebody else is Dad, on a phone of their own. Then the toy says out loud what they tap. */
  isApart?: boolean;
  tell: Tell;
};
/** So long after a tap here, whatever moves was moved by that tap. */
const OURS_MS = 2000;

export function Phone({ side, isFront, onward, isTheirTurn = false, isApart = false, tell }: Props) {
  const seen = side.seen!;
  const { ifs, me } = seen;
  const mine = ifs.find(({ by }) => by === me) ?? null,
    theirs = ifs.find(({ by }) => by !== me) ?? null;
  // Whatever came last is on the screen, until they look at something else.
  const [chosen, choose] = useState<{ among: string; view: string } | null>(null);
  const among = ifs.map(({ id }) => id).join(" ");
  const view = chosen?.among === among ? chosen.view : (ifs[0]?.id ?? "now");
  const idea = ifs.find(({ id }) => id === view) ?? null;

  // A finger in another what if is not in this one.
  const hand = side.hand && side.hand.on === (idea?.id ?? null) ? side.hand : null;
  const { trying, isHeld, holding } = useTrying(side, idea, tell);
  const news = useNews(seen);
  const { isBusy, press } = usePress(tell);
  const scene = sceneOf(seen, idea, trying ?? overThere(hand), news?.id ?? null);
  const source = useSource(scene);
  const other = me === "mia" ? "dad" : "mia",
    them = NAMES[other];
  const tapped = useRef(0);
  const isOurs = Date.now() - tapped.current < OURS_MS;

  // It is only seen once it is really on a screen that somebody has in front of them.
  const isNew = !!idea && idea === theirs && !idea.opened && isFront;
  useEffect(() => {
    if (!isNew) return;
    const look = () => document.hidden || void side.act.look(idea).catch(() => {});
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [isNew, idea?.id]);

  const words = idea
    ? ofIdea({ idea, scene, seen, them, isTheirsHeld: hand?.by !== me && !!hand, isTrying: !!trying })
    : scene.isIf
      ? { title: whatIf(scene.moved, seen.now), under: "Nobody sees this yet." }
      : ofNow(seen, them, isTheirTurn);
  const own = scene.inWay.find((one) => one.isPrivate) ?? null;
  const can = idea && !isHeld && !trying ? choicesFor({ idea, scene, side, own: !!own, them }) : [];
  const canUndo = !idea && !scene.isIf && seen.last?.canUndo;
  return (
    <section
      className={"weekend-phone" + (isFront ? "" : " behind") + (isApart ? " apart" : "")}
      aria-label={`${NAMES[me]}’s phone`}
    >
      {isApart && <Acted {...{ seen, idea, scene }} />}
      <header className="weekend-who">
        {!isApart && (
          <>
            <Face who={me} />
            <b>{NAMES[me]}</b>
          </>
        )}
        {ifs.length > (isApart ? 1 : 0) && (
          <div className="weekend-views" role="group" aria-label="What to look at">
            {[
              { id: "now", says: "Now" },
              ...(ifs.length === 1
                ? [{ id: ifs[0]!.id as string, says: "What if" }]
                : [
                    { id: mine!.id as string, says: "Yours" },
                    { id: theirs!.id as string, says: `${them}’s` },
                  ]),
            ].map(({ id, says }) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => {
                  tapped.current = Date.now();
                  choose({ among, view: id });
                }}
              >
                {says}
              </button>
            ))}
          </div>
        )}
      </header>
      <div className="weekend-says" aria-live="polite">
        {words.isFromThem && !(isApart && other === "dad") && (
          <p className="weekend-from">
            <Face who={other} />
            {them} shows you this:
          </p>
        )}
        <h2>{words.title}</h2>
        <p className={news ? "news" : words.isBad ? "bad" : ""}>
          {news && news.by !== me ? brings(news, me) : words.under}
        </p>
      </div>
      <Board
        label={`${NAMES[me]}’s weekend`}
        toys={scene.toys}
        isIf={scene.isIf}
        ghosts={scene.ghosts}
        source={source}
        carrier={isOurs ? undefined : FACES[other]}
        hand={hand}
        // With an idea of your own open, the weekend as it is only to look at.
        holding={!idea && mine ? null : holding}
      />
      <div className="weekend-does">
        {can.map(({ says, kind, act }) => (
          <button
            key={says}
            type="button"
            className={kind}
            disabled={isBusy}
            onClick={() => {
              tapped.current = Date.now();
              void press(act);
            }}
          >
            {says}
          </button>
        ))}
        {canUndo && (
          <>
            <Link className="go" href={onward.href} onClick={onward.onClick}>
              {onward.says}
            </Link>
            <button
              type="button"
              className="quiet"
              disabled={isBusy}
              onClick={() => press(() => side.act.undo(seen.last!.id))}
            >
              Undo
            </button>
          </>
        )}
        {!can.length && !canUndo && (
          <p>
            {isHeld
              ? "Let go where it should be."
              : !idea && mine
                ? "Your what if is still open."
                : trying
                  ? ""
                  : "Drag anything you share."}
          </p>
        )}
      </div>
    </section>
  );
}

type Words = { title: ReactNode; under: ReactNode; isBad?: boolean; isFromThem?: boolean };

function ofNow({ last, me }: Seen, them: string, isTheirTurn: boolean): Words {
  if (isTheirTurn)
    return { title: `${them} is thinking.`, under: `Or drag something, and show it to ${them} first.` };
  if (!last) return { title: "This weekend", under: `Drag something, and show it to ${them}.` };
  return howItEnded(last, me, them);
}

type About = {
  idea: Idea;
  scene: Scene;
  seen: Seen;
  them: string;
  isTheirsHeld: boolean;
  isTrying: boolean;
};
function ofIdea(about: About): Words {
  const { idea, seen } = about;
  // Whoever has not answered yet hears first of all that somebody else has moved it, and not the page.
  // Once it has been moved here, it is not what they showed any more.
  const isFromThem = idea.by !== seen.me && idea.yes.other && !idea.yes.me && !idea.inWay.length;
  return { ...whatItSays(about), isFromThem };
}
function whatItSays({ idea, scene, seen, them, isTheirsHeld, isTrying }: About): Words {
  const isMine = idea.by === seen.me,
    [clash] = scene.inWay,
    title = whatIf(scene.moved, seen.now);
  const [stuck] = idea.inWay;
  const now = stuck && seen.now.find(({ id }) => id === stuck);
  if (now)
    return {
      title: `This what if is old: ${inside(now.name)} is now ${onAt(now.at)}.`,
      under: null,
    };
  if (clash)
    return {
      title,
      under: clash.isPrivate
        ? `You have ${yours(clash.name)} then. Move it, or skip ${clash.name === "Haircut" ? "that" : inside(clash.name)}.`
        : `${upper(inside(clash.name))} is then, too.`,
      isBad: true,
    };
  if (isTheirsHeld) return { title, under: `${them} is moving it.` };
  if (idea.state === "draft") return { title, under: "Nobody sees this yet." };
  // A yes, or what stood in the way, was about the hour before this one.
  if (isTrying) return { title, under: "It fits your weekend." };
  // What it is stays theirs.
  if (idea.busy) return { title, under: `${them} has something then.` };
  if (idea.yes.other && !isMine && !idea.yes.me) return { title, under: "It fits your weekend." };
  if (idea.yes.other)
    return { title: `${them} says yes ${yesTo(scene)}.`, under: "One tap, and it is real for you both." };
  if (idea.yes.me)
    return {
      title: isMine ? (idea.opened ? `${them} is looking.` : `Waiting for ${them}.`) : "You said yes.",
      under: isMine ? "If something moves there, it moves here." : `It is real when ${them} says yes, too.`,
    };
  // Whoever moves their own idea is for it. So somebody else has moved this one.
  return { title, under: `${isMine ? `${them} has moved it. ` : ""}It fits your weekend.` };
}
const yesTo = ({ moved }: Scene) =>
  moved.length === 1 ? `to ${hour(moved[0]!.at)} ${upon(moved[0]!.at)}` : "to all of it";

type Choice = {
  says: string;
  kind: "go" | "secondary" | "secondary wide" | "quiet";
  act(): Promise<unknown>;
};
type For = { idea: Idea; scene: Scene; side: Side; own: boolean; them: string };
function choicesFor({ idea, scene, side: { act, seen }, own, them }: For): Choice[] {
  const isMine = idea.by === seen!.me;
  const end = (says: string, kind: Choice["kind"] = "quiet"): Choice => ({
    says,
    kind,
    act: () => act.end(idea),
  });
  const isTight = scene.inWay.length > 0 || !!idea.busy;
  // Something else about the same thing is real already. There is one way on: put this one away.
  if (idea.inWay.length) return [end("Put it away", "go")];
  if (idea.state === "draft")
    return [{ says: `Show ${them}`, kind: "go", act: () => act.show(idea, own) }, end("Never mind")];
  const no = end(isMine ? "Take it back" : "No");
  if (idea.yes.me) return [end(isMine ? "Take it back" : "No, after all", "secondary wide")];
  const yes = (says: string): Choice => ({
    says,
    kind: scene.inWay.length ? "secondary" : "go",
    act: () => act.yes(idea, own),
  });
  const [clash] = scene.inWay;
  const first = clash
    ? yes(own ? `Yes, skip it` : "Yes anyway")
    : yes(isMine && idea.yes.other ? "Make it real" : idea.yes.other ? "Yes" : "Yes, like this");
  return isTight
    ? [{ says: "Find me a way", kind: "go", act: () => act.way(idea) }, { ...first, kind: "quiet" }, no]
    : [first, no];
}
