import { inside } from "day-rules";
import { useEffect, useRef, useState } from "react";
import type { Letter, Toy } from "../../live/types";
import "./film.css";

const TOYS: { key: Toy; name: string }[] = [
  { key: "blue", name: "The toy with the blue cap" },
  { key: "pink", name: "The toy in the pink shirt" },
];
const faceOf = (toy: Toy) => `/talk/toy-${toy}.jpg`;

/** A toy says the message. It never starts by itself: whoever opens a link may sit in a quiet room. */
export function Film({ toy, url }: { toy: Toy; url: string }) {
  const film = useRef<HTMLVideoElement>(null);
  const [src, load] = useState<string>();
  const [isPlaying, play] = useState(false);
  const [isLost, lose] = useState(false);
  // Tapped before it was here: then it starts as soon as it is.
  const [isWanted, want] = useState(false);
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
  const start = () =>
    void film.current?.play().then(
      () => want(false),
      // Too long after the tap for a browser that wants one. The button is there again.
      () => want(false),
    );
  useEffect(() => {
    if (src && isWanted) start();
  }, [src]);
  // The message says the same, and stands under it.
  if (isLost) return null;
  return (
    <div className="toy-film">
      <video
        ref={film}
        src={src}
        poster={faceOf(toy)}
        playsInline
        onLoadedMetadata={(event) => hold(event.currentTarget.videoWidth === 0)}
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onEnded={() => {
          play(false);
          see(true);
        }}
        onError={() => src && lose(true)}
      />
      {isStill && <img src={faceOf(toy)} alt="" className={isPlaying ? "speaks" : undefined} />}
      {!isPlaying && (
        <button
          type="button"
          disabled={isWanted}
          onClick={() => {
            want(true);
            if (src) start();
          }}
        >
          {isWanted ? "One moment" : wasSeen ? "Play again" : "Play the message"}
        </button>
      )}
    </div>
  );
}

type Props = { name: string; letter: Letter; make(toy: Toy): void };

/** Let a toy ask for you. It is there when they open the link, and the message is fine without it. */
export function AskByFilm({ name, letter: { film }, make }: Props) {
  const [isChoosing, choose] = useState(false);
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
        <Film toy={film.toy} url={film.url} />
        <small>{inside(name)} sees this first when the link opens.</small>
      </span>
    );
  if (!isChoosing)
    return (
      <button type="button" className="quiet" onClick={() => choose(true)}>
        {film ? "The video did not work. Try again" : "Let a toy ask by video"}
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
            make(key);
          }}
        >
          <img src={faceOf(key)} alt="" />
        </button>
      ))}
      <small>Who should ask? Hedra makes the video from this message.</small>
    </span>
  );
}
