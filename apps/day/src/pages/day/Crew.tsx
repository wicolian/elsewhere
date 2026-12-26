import type { TemperKey } from "day-rules";
import { useEffect, useRef, useState } from "react";
import { useVoice } from "../../live/speech/useVoice";
import type { DayApp, Plan } from "../../live/types";
import { fetchFilm, isCalm } from "./films";

/** What each planner believes in, word for word as on its film. True of every plan it makes. */
export const CREED: Record<TemperKey, string> = {
  ask: "You don’t have to do this alone. Let’s just ask somebody!",
  keep: "A promise is a promise. I try to keep every single one.",
  big: "Everything else can move. The big one comes first!",
  quiet: "Shh. The fewer people hear about this, the better.",
  home: "Stay in. We can do most of this in slippers.",
  room: "Slow down. This day needs some air in it.",
  evening: "Work can end. The evening is yours, darling.",
  people: "Meetings can wait. People can’t.",
};
export const creedOf = (key: string): string | undefined => CREED[key as TemperKey];

/** The face of a planner, small, next to its name. */
export const Mugshot = ({ of }: { of: string }) => (
  <img className="mugshot" src={`/crew/${of}-s.webp`} alt="" width="128" height="128" />
);

/** `nod`: moves once, without a sound. `creed`: says it out loud. `talk`: its mouth moves for as long as another voice lasts. */
export type Does = "nod" | "creed" | "talk" | null;
type OnFilmProps = { of: string; does: Does; ended?(): void };
export function OnFilm({ of, does, ended }: OnFilmProps) {
  const film = useRef<HTMLVideoElement>(null);
  const [src, load] = useState<string>();
  const end = useRef(ended);
  useEffect(() => void (end.current = ended));
  useEffect(() => {
    let gone = false;
    // Without the film there is still the picture, and every word is on the page.
    fetchFilm(`/crew/${of}.mp4`).then(
      (got) => gone || load(got),
      () => {},
    );
    return () => void (gone = true);
  }, [of]);
  useEffect(() => {
    const node = film.current!;
    if (!does || (isCalm() && does !== "creed")) {
      node.pause();
      if (node.currentTime) node.currentTime = 0;
      return;
    }
    if (!src) return does === "creed" ? end.current?.() : undefined;
    node.muted = does !== "creed";
    node.loop = does === "talk";
    node.currentTime = 0;
    node.play().catch(() => end.current?.());
  }, [does, src]);
  return (
    <video
      ref={film}
      src={src}
      poster={`/crew/${of}.webp`}
      playsInline
      preload="auto"
      aria-hidden="true"
      onEnded={() => end.current?.()}
    />
  );
}

/** Tap a planner, and it tells you what it believes in, and then its plan. */
export function Pitch({ app, plan }: { app: DayApp; plan: Plan }) {
  const [does, act] = useState<Does>("nod");
  const voice = useVoice();
  const aloud = app.talk?.aloud;
  /** The plan is on its way while the planner still says the first thing, so there is no gap between the two. */
  const next = useRef<Promise<ArrayBuffer>>(undefined);
  const isOn = does === "creed" || voice.state !== null;
  const stop = () => {
    voice.hush();
    next.current = undefined;
    act(null);
  };
  const start = () => {
    voice.ready();
    next.current = aloud?.(plan.key, "plan");
    next.current?.catch(() => {});
    act("creed");
  };
  const go = () => {
    const plays = next.current;
    act(null);
    // Its plan is written next to it. A voice that does not come is no trouble.
    if (does === "creed" && plays) voice.say(() => plays).catch(() => {});
  };
  return (
    <button
      type="button"
      className={"pitch" + (isOn ? " on" : "")}
      aria-label={isOn ? "Stop" : `Hear ${plan.name}`}
      onClick={isOn ? stop : start}
    >
      <OnFilm of={plan.key} does={voice.state === "saying" ? "talk" : does} ended={go} />
      <span aria-hidden="true">{isOn ? "Stop" : "Hear me out"}</span>
    </button>
  );
}
