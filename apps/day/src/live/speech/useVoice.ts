import { useEffect, useRef, useState } from "react";

/** A moment of nothing. A browser only plays what a tap began, and the real sound is not there yet when they tap. */
const NOTHING = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

/** A sound that a tap has already begun, for a voice that starts by itself later on. Safari asks for the very same one. */
let begun: HTMLAudioElement | null = null;
/** Call it in a tap, when somebody is going to say something later that nobody taps for. */
export function begin() {
  begun = new Audio(NOTHING);
  begun.play().catch(() => {});
}

export type Voice = {
  /** `getting` it, or saying it out loud. null: quiet */
  state: "getting" | "saying" | null;
  /** Call it in the tap itself, when the sound comes later than that */
  ready(): void;
  /** Rejects when there is no sound to get. A browser that does not want to play it only stays quiet, and this says so */
  say(get: () => Promise<ArrayBuffer | Blob>): Promise<boolean>;
  hush(): void;
  /** The second it is at, and the sound itself, for a mouth that goes with it */
  now(): number;
  lasts(): number;
  sound(): Blob | null;
};

/** One voice on the page. What it says next takes the place of what it is saying. */
export function useVoice(): Voice {
  const [state, setState] = useState<Voice["state"]>(null);
  const sound = useRef<HTMLAudioElement | null>(null);
  /** Counts what it was asked to say, so that a slow answer never talks over a later one. */
  const turn = useRef(0);
  const blob = useRef<Blob | null>(null);
  const here = () => {
    if (!sound.current) {
      sound.current = begun ?? new Audio();
      begun = null;
    }
    return sound.current;
  };
  const hush = () => {
    turn.current += 1;
    if (sound.current) {
      sound.current.pause();
      if (sound.current.src.startsWith("blob:")) URL.revokeObjectURL(sound.current.src);
    }
    setState(null);
  };
  useEffect(() => () => hush(), []);

  return {
    state,
    hush,
    now: () => sound.current?.currentTime ?? 0,
    lasts: () => sound.current?.duration || Infinity,
    sound: () => blob.current,
    ready() {
      hush();
      here().src = NOTHING;
      void here()
        .play()
        .catch(() => {});
    },
    async say(get) {
      hush();
      const mine = turn.current;
      const isOver = () => mine !== turn.current;
      setState("getting");
      try {
        const bytes = await get();
        if (isOver()) return false;
        const player = here();
        blob.current = bytes instanceof Blob ? bytes : new Blob([bytes], { type: "audio/mpeg" });
        player.src = URL.createObjectURL(blob.current);
        player.onended = () => isOver() || hush();
        return await player.play().then(
          () => {
            if (!isOver()) setState("saying");
            return true;
          },
          () => {
            if (!isOver()) hush();
            return false;
          },
        );
      } catch (error) {
        if (isOver()) return false;
        hush();
        throw error;
      }
    },
  };
}
