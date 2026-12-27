import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useVoice } from "../../live/speech/useVoice";
import { loadReel, mouthOf, piecesFor, type Piece } from "../weekend/mouth";
import { isCalm } from "./films";

/** Every word, and the second at which it begins in `public/talk/dad-song.mp3`. */
const SONG: [string, number][][] = [
  [
    ["Leo,", 0.28],
    ["Leo,", 1.7],
    ["sleep", 2.9],
    ["it", 3.42],
    ["through.", 3.66],
  ],
  [
    ["Sunday", 5.14],
    ["night", 5.86],
    ["I’ll", 6.22],
    ["sing", 6.58],
    ["for", 7.02],
    ["you.", 7.42],
  ],
  [
    ["Soup", 8.64],
    ["and", 8.98],
    ["sunshine,", 9.28],
    ["hugs", 10.42],
    ["in", 10.82],
    ["line.", 11.06],
  ],
  [
    ["Little", 12.26],
    ["Leo,", 12.64],
    ["you’ll", 13.62],
    ["be", 13.9],
    ["fine.", 14.2],
  ],
];
const LASTS = 14.7;
/** He waits so long for his own pictures. Then he sings all the same. */
const PATIENCE_MS = 6000;

type Props = { isOn: boolean; begin(stop: () => void): void; end(): void; says: string };

/** Nobody filmed this. The voice is one file, and his mouth comes from the reel of his other films. */
export function Song({ isOn, begin, end, says }: Props) {
  const [at, move] = useState<number | null>(null);
  const [wasSung, sung] = useState(false);
  const [top, bring] = useState<0 | 1 | null>(null);
  const films = useRef<(HTMLVideoElement | null)[]>([null, null]);
  const stage = useRef<HTMLDivElement>(null);
  const voice = useVoice();
  const heard = useRef(voice);
  heard.current = voice;
  const turn = useRef(0);
  const stops = useRef<() => void>(undefined);
  const isOpen = isOn || wasSung;
  useEffect(() => {
    if (isOn) stage.current?.scrollIntoView({ block: "nearest", behavior: isCalm() ? "instant" : "smooth" });
  }, [isOn]);
  const stop = () => {
    turn.current++;
    stops.current?.();
    stops.current = undefined;
    films.current.forEach((node) => node?.pause());
    heard.current.hush();
    move(null);
    bring(null);
  };
  useEffect(() => () => void (turn.current++, stops.current?.()), []);

  async function sing() {
    begin(stop);
    const mine = ++turn.current;
    const gone = () => mine !== turn.current;
    voice.ready();
    sung(true);
    // The number is new with every deploy that changes it: a missing file is remembered for hours in front of us.
    const song = await fetch("/talk/dad-song.mp3?v=1")
      .then((got) => (got.ok ? got.arrayBuffer() : null))
      .catch(() => null);
    const pictures = song && !isCalm() ? Promise.all([piecesFor(song.slice(0)), loadReel()]) : null;
    const late = new Promise<null>((ok) => setTimeout(() => ok(null), PATIENCE_MS));
    const pieces: Piece[] | null = pictures
      ? await Promise.race([pictures.then(([all]) => all).catch(() => null), late])
      : null;
    if (gone()) return;
    const isLoud = !!song && (await voice.say(async () => song).catch(() => false));
    if (gone()) return;
    // Without a sound the words come all the same, at the pace of the song.
    const began = performance.now();
    const now = () => (isLoud ? heard.current.now() : (performance.now() - began) / 1000);
    let front: 0 | 1 = 1;
    let still: (() => void) | undefined;
    const tick = setInterval(() => {
      const second = now();
      const isOver = second >= LASTS || (isLoud && second > 1 && heard.current.state === null);
      move(second);
      if (!isOver) return;
      stop();
      end();
    }, 60);
    stops.current = () => {
      clearInterval(tick);
      still?.();
    };
    if (!pieces) return;
    const stand = {
      films: films.current,
      front: () => front,
      bring: (which: 0 | 1) => bring((front = which)),
    };
    const quiet = await mouthOf(pieces, { ...voice, now }, stand).catch(() => undefined);
    if (gone()) quiet?.();
    else still = quiet;
  }

  if (!isOpen)
    return (
      <button type="button" className="missed for-leo" onClick={() => void sing()}>
        <span className="who">
          <img src="/talk/show-hello.webp" alt="" width="480" height="480" />
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 5.500v13l11-6.500z" />
          </svg>
        </span>
        <span>
          <b>Dad has something for Leo</b>
          <span>{says}</span>
        </span>
      </button>
    );
  return (
    <div className="song" ref={stage}>
      <div className="song-face">
        <img src="/talk/show-hello.webp" alt="Dad" width="480" height="480" />
        {([0, 1] as const).map((i) => (
          <video
            key={i}
            ref={(node) => void (films.current[i] = node)}
            className={top === i ? "on" : ""}
            muted
            playsInline
            preload="none"
            aria-hidden="true"
          />
        ))}
      </div>
      <div className="song-words">
        <p className="unseen" role="status">
          {isOn && at === null ? "Dad clears his throat" : ""}
        </p>
        {SONG.map((line, i) => (
          <p key={i} className="lyric">
            {line.map(([word, from], n) => (
              <span key={n} className={!isOn || (at !== null && at >= from) ? "sung" : ""}>
                {word}{" "}
              </span>
            ))}
          </p>
        ))}
        <div className="song-taps">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              if (!isOn) return void sing();
              stop();
              end();
            }}
          >
            {!isOn ? "Sing it again" : at === null ? "He clears his throat" : "Stop"}
          </button>
          <small>
            Nobody filmed this. <Link href="/made">How he sings</Link>
          </small>
        </div>
      </div>
    </div>
  );
}
