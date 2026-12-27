// A toy that says a line nobody has filmed: a film of it talking, and its mouth is only open while there is a voice.
import { useEffect, useRef } from "react";
import type { Toy } from "../../live/types";
import type { Voice } from "../../live/speech/useVoice";
import { isCalm } from "../day/films";
import { moveLips } from "../day/lips";
import { faceOf } from "./faces";
import "../day/film.css";

type Props = {
  toy: Toy;
  voice: Voice;
  /** What the button says while it is quiet. Without it there is no button. */
  play?: string | undefined;
  hear?(): void;
  /** It talks without a sound until somebody wants to hear it. */
  isAlive?: boolean;
};
export function Talker({ toy, voice, play, hear, isAlive = false }: Props) {
  const film = useRef<HTMLVideoElement>(null);
  const isSaying = voice.state === "saying";
  const its = useRef(voice);
  its.current = voice;
  useEffect(() => {
    const node = film.current;
    if (!node || !isSaying) return;
    node.muted = true;
    node.play().catch(() => {});
    const still = moveLips(node, {
      ...its.current,
      now: () => its.current.now(),
      sound: () => its.current.sound(),
    });
    return () => {
      still();
      node.pause();
      node.currentTime = 0;
    };
  }, [isSaying]);
  const isIdle = isAlive && !voice.state && !isCalm();
  useEffect(() => {
    const node = film.current;
    if (!node || !isIdle) return;
    node.muted = true;
    node.play().catch(() => {});
    return () => node.pause();
  }, [isIdle]);
  return (
    <div className="toy-film">
      <video
        ref={film}
        src={`/talk/toy-${toy}-talks.mp4`}
        poster={faceOf(toy)}
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      {play && hear && !voice.state && (
        <button type="button" onClick={hear}>
          {play}
        </button>
      )}
    </div>
  );
}

/** The sound behind an address. */
export const soundAt = (url: string) => async () => {
  const got = await fetch(url);
  if (!got.ok) throw new Error("no sound");
  return got.arrayBuffer();
};
