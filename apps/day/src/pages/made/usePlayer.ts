import { useEffect, useRef, useState } from "react";
import { useVoice } from "../../live/speech/useVoice";
import { fetchFilm } from "../day/films";
import { loadReel, mouthOf, piecesFor } from "../weekend/mouth";

type State = "loading" | "playing" | "ended" | "failed";
export type Player = ReturnType<typeof usePlayer>;

/** The wall and both examples share one turn. A slow download can never take it back. */
export function usePlayer() {
  const [current, show] = useState<{ id: string; state: State }>();
  const turn = useRef(0);
  const stop = useRef<() => void>(() => {});
  const voice = useVoice();
  useEffect(
    () => () => {
      turn.current++;
      stop.current();
    },
    [],
  );

  function begin(id: string) {
    const mine = ++turn.current;
    stop.current();
    voice.hush();
    if (active(id)) {
      show(undefined);
      return;
    }
    const set = (state: State) => {
      if (mine === turn.current) show({ id, state });
    };
    set("loading");
    return { set, gone: () => mine !== turn.current };
  }
  const active = (id: string) =>
    current?.id === id && (current.state === "loading" || current.state === "playing");

  async function film(id: string, path: string, node: HTMLVideoElement) {
    const next = begin(id);
    if (!next) return;
    stop.current = () => {
      node.onended = null;
      node.pause();
    };
    try {
      const src = await fetchFilm(`/${path}.mp4`);
      if (next.gone()) return;
      node.src = src;
      node.onended = () => next.set("ended");
      await node.play();
      next.set("playing");
    } catch {
      next.set("failed");
    }
  }

  // The same two alternating players as on Dad's phone. Only the audio track
  // of the example goes into the cut. The pictures come from the silent reel.
  const films = useRef<(HTMLVideoElement | null)[]>([null, null]);
  const [front, bring] = useState<0 | 1>();
  useEffect(() => {
    if (current?.id === "reel" && current.state === "playing" && !voice.state) {
      stop.current();
      show({ id: "reel", state: "ended" });
    }
  }, [current, voice.state]);

  async function reel() {
    const next = begin("reel");
    if (!next) return;
    voice.ready();
    bring(undefined);
    let clear: (() => void) | undefined;
    let top: 0 | 1 = 1;
    stop.current = () => {
      clear?.();
      films.current.forEach((node) => node?.pause());
    };
    try {
      const source = await fetchFilm("/talk/show-early.mp4");
      if (next.gone()) return;
      const clip = await fetch(source).then((r) => r.blob());
      const [pieces] = await Promise.all([piecesFor(await clip.arrayBuffer()), loadReel()]);
      if (next.gone()) return;
      clear = await mouthOf(pieces, voice, {
        films: films.current,
        front: () => top,
        bring: (which) => bring((top = which)),
      });
      if (next.gone()) return clear();
      const started = await voice.say(async () => clip);
      if (!started) throw new Error("No sound");
      next.set("playing");
    } catch {
      if (next.gone()) return;
      stop.current();
      voice.hush();
      next.set("failed");
    }
  }

  function status(id: string) {
    if (current?.id !== id) return;
    if (current.state === "failed") return "Couldn’t play this one. Tap to try again.";
    if (current.state === "loading") return "Loading…";
  }
  return { current, active, film, reel, films, front, status };
}
