// Dad, with his face and his voice. The clips were made ahead with Hedra, one for each way an idea can go. The words are always
// there. The sound waits for a tap, because whoever opens a page may sit in a quiet room.
import { useCallback, useEffect, useRef, useState } from "react";
import { LINES, type Line } from "../../../convex/weekend/lines";
import { fetchFilm, isCalm } from "../day/films";

export const DADS_FACE = "/talk/show-hello.webp";
const fetchLine = (line: Line) => fetchFilm(`/talk/show-${line}.mp4`);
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
  line: Line;
  n: number;
  /** What he would say if they let go now. */
  next: Line | null;
  /** -1 to 1: where he looks. */
  lean: number;
};
export function Dad({ line, n, next, lean }: Props) {
  const films = useRef<(HTMLVideoElement | null)[]>([null, null]);
  /** Which of the two is on top. The other one gets ready behind it, so he never blinks out between two lines. */
  const [top, bring] = useState<0 | 1 | null>(null);
  const front = useRef<0 | 1>(1);
  const [isLoud, setLoud] = useState(false);
  const loud = useRef(false);
  const [isSpeaking, speak] = useState(false);
  useEffect(() => void loadAhead(), []);

  const play = useCallback(async (line: Line, isWanted: boolean) => {
    if (isCalm() && !isWanted) return;
    const back = front.current ? 0 : 1,
      node = films.current[back];
    if (!node) return;
    try {
      const src = await fetchLine(line);
      if (node.src !== src) node.src = src;
      if (node.currentTime) node.currentTime = 0;
      node.muted = !loud.current;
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
  useEffect(() => void play(line, false), [line, n, play]);
  // While something is in the air, the clip for where it is now stands ready behind him.
  useEffect(() => {
    if (!next || isCalm()) return;
    void fetchLine(next).then(
      (src) => {
        const node = films.current[front.current ? 0 : 1];
        if (node && node.src !== src) node.src = src;
      },
      () => {},
    );
  }, [next]);

  const listen = () => {
    loud.current = !isLoud;
    setLoud(!isLoud);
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
  const { says, from, until } = LINES[line];
  const words = says.split(" ");
  return (
    <section className="dad" aria-label="Dad">
      <div className={"dad-face" + (isSpeaking ? " speaks" : "")} style={{ "--lean": lean } as object}>
        <img
          src={`/talk/show-${line}.webp`}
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
      </div>
      <div className="dad-words">
        <p className="dad-says" key={n} aria-live="polite">
          <span className="unseen">Dad says: {says}</span>
          {words.map((word, i) => (
            <span
              key={i}
              aria-hidden="true"
              style={{ animationDelay: `${Math.round(from + ((until - from) * i) / words.length)}ms` }}
            >
              {word}{" "}
            </span>
          ))}
        </p>
        <button type="button" className="dad-sound" aria-pressed={isLoud} onClick={listen}>
          <Speaker isLoud={isLoud} />
          {isLoud ? "Sound on" : "Hear him"}
        </button>
      </div>
    </section>
  );
}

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
