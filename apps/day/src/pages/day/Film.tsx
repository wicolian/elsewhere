import { inside } from "day-rules";
import { useEffect, useRef, useState } from "react";
import type { Letter, Toy } from "../../live/types";
import { faceOf } from "../weekend/faces";
import { isCalm } from "./films";
import "./film.css";

const TOYS: { key: Toy; name: string }[] = [
  { key: "blue", name: "The toy with the blue cap" },
  { key: "pink", name: "The toy in the pink shirt" },
];

/** A toy says the message. It never starts by itself: whoever opens a link may sit in a quiet room. */
export function Film({
  face,
  url,
  play: label = "Play the message",
  isDue = false,
  isAlive = false,
  onEnd,
}: {
  face: string;
  url: string;
  play?: string;
  /** They have just had it made, with a tap. So it starts by itself, where the browser lets it. */
  isDue?: boolean;
  /** It moves without a sound until they tap, so that nobody takes it for a picture. */
  isAlive?: boolean;
  onEnd?(): void;
}) {
  const film = useRef<HTMLVideoElement>(null);
  const [src, load] = useState<string>();
  const [isPlaying, play] = useState(false);
  const [isLost, lose] = useState(false);
  // Tapped before it was here: then it starts as soon as it is.
  const [isWanted, want] = useState(isDue);
  const [wasSeen, see] = useState(false);
  // When the film did not work out there is only the voice, and the toy nods along.
  const [isStill, hold] = useState(false);
  // As a whole and not in pieces: Safari plays no film from a server that cannot send it in pieces.
  useEffect(() => {
    let made = "",
      gone = false;
    fetch(url)
      .then((got) => (got.ok ? got.blob() : Promise.reject(new Error("no film"))))
      .then((blob) => gone || load((made = URL.createObjectURL(blob))))
      .catch(() => gone || lose(true));
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [url]);
  const [isIdle, idle] = useState(isAlive && !isDue && !isCalm());
  const start = () => {
    const node = film.current;
    if (!node) return;
    if (isIdle) {
      idle(false);
      node.pause();
      node.currentTime = 0;
      node.loop = false;
      node.muted = false;
    }
    // Too long after the tap for a browser that wants one, it does not play. The button is there again.
    void node.play().then(
      () => (play(true), want(false)),
      () => want(false),
    );
  };
  useEffect(() => {
    const node = film.current;
    if (!src || !node) return;
    if (isWanted) return start();
    if (!isIdle) return;
    node.muted = true;
    node.loop = true;
    node.play().catch(() => {});
  }, [src]);
  // It could not be fetched. Whoever waits for its end does not wait for ever.
  const ended = useRef(onEnd);
  ended.current = onEnd;
  useEffect(() => {
    if (isLost) ended.current?.();
  }, [isLost]);
  // The message says the same, and stands under it.
  if (isLost) return null;
  return (
    <div className="toy-film">
      <video
        ref={film}
        src={src}
        poster={face}
        playsInline
        onLoadedMetadata={(event) => hold(event.currentTarget.videoWidth === 0)}
        onPlay={(event) => event.currentTarget.muted || play(true)}
        onPause={() => play(false)}
        onEnded={() => {
          play(false);
          see(true);
          onEnd?.();
        }}
        onError={() => src && lose(true)}
      />
      {isStill && <img src={face} alt="" className={isPlaying ? "speaks" : undefined} />}
      {!isPlaying && (
        <button
          type="button"
          disabled={isWanted}
          onClick={() => {
            want(true);
            if (src) start();
          }}
        >
          {isWanted ? "One moment" : wasSeen ? "Play again" : label}
        </button>
      )}
    </div>
  );
}

type Props = { name: string; letter: Letter; make(toy: Toy): Promise<boolean> };

/** Let a toy ask for you. It is there when they open the link, and the message is fine without it. */
export function AskByFilm({ name, letter: { film }, make }: Props) {
  const [isChoosing, choose] = useState(false);
  const [isRefused, refuse] = useState(false);
  if (film?.state === "making")
    return (
      <span className="filming" role="status">
        <img src={faceOf(film.toy)} alt="" />
        <small>Making the video. It takes about half a minute.</small>
      </span>
    );
  if (film?.state === "ready" && film.url)
    return (
      <span className="filmed">
        <Film face={faceOf(film.toy)} url={film.url} />
        <small>{inside(name)} sees this first when the link opens.</small>
      </span>
    );
  if (isRefused) return <Example again={null} />;
  if (film && !isChoosing) return <Example again={() => choose(true)} />;
  if (!isChoosing)
    return (
      <button type="button" className="quiet" onClick={() => choose(true)}>
        Let a toy ask by video
      </button>
    );
  return (
    <span className="filming">
      {TOYS.map(({ key, name }) => (
        <button
          key={key}
          type="button"
          aria-label={name}
          onClick={() => {
            choose(false);
            void make(key).then((isMaking) => refuse(!isMaking));
          }}
        >
          <img src={faceOf(key)} alt="" />
        </button>
      ))}
      <small>Who should ask? Hedra makes the video from this message.</small>
    </span>
  );
}

/** When there can be no film of this message, whatever the reason: one that is there already, so that they see what it is like. */
const Example = ({ again }: { again: (() => void) | null }) => (
  <span className="filmed">
    <Film face="/talk/you-ask.webp" url="/talk/you-ask.mp4" play="Play an example" />
    <small>
      No more videos right now. In this one, made earlier, a toy asks a friend for a favour. Your message
      works without one.
    </small>
    {again && (
      <button type="button" className="quiet" onClick={again}>
        Try yours again
      </button>
    )}
  </span>
);
