// Dad, with his face and his voice. The clips were made ahead with Hedra, one for each way an idea can go. The words are always
// there. The sound waits for a tap, because whoever opens a page may sit in a quiet room.
import { useCallback, useEffect, useRef, useState } from "react";
import { filmed } from "virtual:filmed";
import { LINES, MORE, type Line, type More } from "../../../convex/weekend/lines";
import type { Voice } from "../../live/speech/useVoice";
import { fetchFilm, isCalm } from "../day/films";
import { moveLips } from "../day/lips";
import { loadReel, mouthOf, piecesFor, soon, type Piece } from "./mouth";

export const DADS_FACE = "/talk/show-hello.webp";
const fetchLine = (line: Line | More) => fetchFilm(`/talk/show-${line}.mp4`);
/** One of the lines without an answer in them: the clip, or the words that he says without one. */
export const lineOf = (more: More) =>
  filmed.includes(more) ? { line: more, words: null } : { line: "hello" as const, words: MORE[more].says };
/** What he most likely says next, first. */
const AHEAD: Line[] = [
  "hello",
  "choir",
  "works",
  "moved",
  "football",
  "early",
  "clash",
  "swim",
  "late",
  "again",
  "done",
  "back",
];
/** All of his lines, before he needs them. One after the other, so that they do not stand in each other's way. */
async function loadAhead() {
  for (const line of AHEAD) {
    new Image().src = `/talk/show-${line}.webp`;
    await fetchLine(line).catch(() => {});
  }
}

type Props = {
  line: Line | More;
  n: number;
  /** What he would say if they let go now. */
  next: Line | null;
  /** -1 to 1: where he looks. */
  lean: number;
  /** What he answers to something you said. Then his mouth moves in the clip of that line, and these are the words. */
  words: string | null;
  voice: Voice;
  /** The sound of those words */
  aloud(n: number): Promise<ArrayBuffer>;
  /** Nobody has asked him. Then he only says it out loud to whoever hears him already. */
  isUnasked?: boolean;
  /** The school is on his phone. */
  rings?: boolean;
  /** Whether they want to hear him. It is kept outside, because he can be on the page twice. */
  isLoud: boolean;
  setLoud(is: boolean): void;
  /** You have said something, and he has not answered yet. */
  isAsked: boolean;
  /** Goes to the line where you talk to him. Missing where he can't answer. */
  talk?: () => void;
  /** Says the one thing to him that changes his mind, where the line below is out of sight. */
  sing?: (() => void) | undefined;
};
/** How long he needs for one letter, when nobody hears him. */
const LETTER_MS = 58;
export function Dad(props: Props) {
  const {
    line,
    n,
    next,
    lean,
    words: own,
    voice,
    aloud,
    isAsked,
    isUnasked = false,
    rings,
    talk,
    sing,
  } = props;
  const { isLoud, setLoud } = props;
  const films = useRef<(HTMLVideoElement | null)[]>([null, null]);
  /** Which of the two is on top. The other one gets ready behind it, so he never blinks out between two lines. */
  const [top, bring] = useState<0 | 1 | null>(null);
  const front = useRef<0 | 1>(1);
  const loud = useRef(isLoud);
  const [isSpeaking, speak] = useState(false);
  useEffect(() => void loadAhead(), []);

  /** `isMute`: only his face, for words that are not in the clip. */
  const play = useCallback(async (line: Line | More, isWanted: boolean, isMute = false) => {
    if (isCalm() && !isWanted) return;
    const back = front.current ? 0 : 1,
      node = films.current[back];
    if (!node) return;
    try {
      const src = await fetchLine(line);
      if (node.src !== src) node.src = src;
      if (node.currentTime) node.currentTime = 0;
      node.muted = isMute || !loud.current;
      node.loop = isMute;
      await node.play().catch(async () => {
        // This browser wants another tap for sound. He speaks on without.
        node.muted = true;
        await node.play();
      });
      films.current[front.current]?.pause();
      front.current = back;
      bring(back);
      speak(true);
    } catch {
      bring(null); // the picture and the words carry it
    }
  }, []);
  const his = useRef({ voice, aloud });
  useEffect(() => void (his.current = { voice, aloud }));
  /** He says words that are in no clip. His mouth moves in pictures from all of them. Gives back how to stop that. */
  const sayOwn = useCallback(
    (n: number, begun: () => void) => {
      let gone = false;
      let still: (() => void) | undefined;
      const { voice, aloud } = his.current;
      let pieces: Promise<Piece[]> | undefined;
      const get = async () => {
        const sound = await aloud(n);
        // Taking a sound apart empties it, so that gets one of its own.
        if (!isCalm()) (pieces = piecesFor(sound.slice(0))).catch(() => {});
        return sound;
      };
      void voice
        .say(get)
        .catch(() => false)
        .then(async (isOut) => {
          if (gone) return;
          begun();
          if (!isOut || isCalm()) return;
          setLoud((loud.current = true));
          const stage = {
            films: films.current,
            front: () => front.current,
            bring: (which: 0 | 1) => bring((front.current = which)),
          };
          speak(true);
          const all = await soon(Promise.all([pieces!, loadReel()]).then(([all]) => all));
          if (gone) return;
          if (all) {
            const stop = await mouthOf(all, his.current.voice, stage);
            return gone ? stop() : void (still = stop);
          }
          // The reel is not here yet, or this browser can't take the sound apart: one film goes on and off with the voice.
          await play(line, false, true);
          const node = films.current[front.current];
          if (gone || !node) return;
          still = moveLips(node, his.current.voice);
        });
      return () => {
        gone = true;
        still?.();
      };
    },
    [line, play],
  );
  const stop = useRef<(() => void) | undefined>(undefined);
  // The words wait a moment for the voice, so that both come together.
  const [heard, hear] = useState(-1);
  useEffect(() => {
    if (own === null || (isUnasked && !loud.current)) {
      his.current.voice.hush();
      hear(n);
      // An answer that has a clip. They asked for it, so they hear it.
      if (line in MORE && !isUnasked) setLoud((loud.current = true));
      void play(line, false);
      return;
    }
    const late = setTimeout(() => hear(n), 1600);
    stop.current = sayOwn(n, () => {
      clearTimeout(late);
      hear(n);
    });
    return () => {
      clearTimeout(late);
      stop.current?.();
    };
  }, [line, n, own, isUnasked, play, sayOwn]);
  const isTalking = own !== null && voice.state === "saying";
  useEffect(() => {
    if (own === null || isTalking) return;
    films.current.forEach((node) => node?.pause());
    speak(false);
  }, [own, isTalking]);
  // While something is in the air, the clip for where it is now stands ready behind him.
  useEffect(() => {
    if (!next || isCalm() || isTalking) return;
    void fetchLine(next).then(
      (src) => {
        const node = films.current[front.current ? 0 : 1];
        if (node && node.src !== src) node.src = src;
      },
      () => {},
    );
  }, [next, isTalking]);
  // They have asked him something, so words that nobody filmed are on their way.
  useEffect(() => void (isAsked && !isCalm() && loadReel().catch(() => {})), [isAsked]);

  const listen = () => {
    loud.current = !isLoud;
    setLoud(!isLoud);
    if (isLoud) voice.hush();
    // What he answered is not in any clip.
    else if (own !== null) {
      voice.ready();
      stop.current?.();
      return void (stop.current = sayOwn(n, () => {}));
    }
    if (isLoud) return films.current.forEach((node) => node && (node.muted = true));
    // A phone lets only those speak that were started by a finger, so both start now.
    films.current.forEach((node) => {
      if (!node?.src) return;
      node.muted = false;
      void node.play().catch(() => {});
    });
    films.current[front.current ? 0 : 1]?.pause();
    void play(line, true);
  };
  const { says, from, until } =
    own === null ? { ...LINES, ...MORE }[line] : { says: own, from: 0, until: own.length * LETTER_MS };
  const isThinking = isAsked || (own !== null && heard !== n);
  const words = says.split(" ");
  return (
    <section className="dad" aria-label="Dad">
      <div className={"dad-face" + (isSpeaking ? " speaks" : "")} style={{ "--lean": lean } as object}>
        <img
          src={`/talk/show-${line in LINES ? line : "hello"}.webp`}
          alt="Dad, a small toy man with big glasses"
          width="480"
          height="480"
        />
        {([0, 1] as const).map((i) => (
          <video
            key={i}
            ref={(node) => void (films.current[i] = node)}
            className={top === i && !(isCalm() && isLoud) ? "on" : ""}
            muted
            playsInline
            preload="auto"
            onEnded={() => i === front.current && speak(false)}
          />
        ))}
        {rings && (
          <span className="dad-phone">
            <img src="/talk/school.webp" alt="Leo’s school is calling" width="480" height="480" />
          </span>
        )}
      </div>
      <div className="dad-words">
        <p className={"dad-says" + (says.length > 60 ? " long" : "")} key={n} aria-live="polite">
          <span className="unseen">{isThinking ? "Dad is thinking" : `Dad says: ${says}`}</span>
          {isThinking && <Dots />}
          {(isThinking ? [] : words).map((word, i) => (
            <span
              key={i}
              aria-hidden="true"
              style={{ animationDelay: `${Math.round(from + ((until - from) * i) / words.length)}ms` }}
            >
              {word}{" "}
            </span>
          ))}
        </p>
        <div className="dad-taps">
          <button type="button" className="dad-sound" onClick={listen}>
            <Speaker isLoud={!isLoud} />
            {isLoud ? "Mute him" : "Hear him"}
          </button>
          {sing && (
            <button type="button" className="dad-sound sing" onClick={sing}>
              Sing for us!
            </button>
          )}
          {talk && (
            <button type="button" className="dad-sound" onClick={talk}>
              Talk to him
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

const Dots = () => (
  <span className="dad-dots" aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);

const Speaker = ({ isLoud }: { isLoud: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor" />
    {isLoud ? (
      <path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" />
    ) : (
      <path d="M16 9.500l5 5M21 9.500l-5 5" />
    )}
  </svg>
);
