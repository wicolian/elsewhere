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

/** Time to read a creed when nobody says it. */
const READ_MS = 3400;

/** The face of a planner, small, next to its name. */
export const Mugshot = ({ of }: { of: string }) => (
  <img className="mugshot" src={`/crew/${of}-s.webp`} alt="" width="128" height="128" />
);

/** `nod`: moves once, without a sound. `creed`: says it out loud. `talk`: its mouth moves for as long as another voice lasts. */
export type Does = "nod" | "creed" | "talk" | null;
type OnFilmProps = { of: string; does: Does; ended?(): void };
export function OnFilm({ of, does, ended }: OnFilmProps) {
  const film = useRef<HTMLVideoElement>(null);
  /** null: the film did not come. */
  const [src, load] = useState<string | null>();
  const end = useRef(ended);
  useEffect(() => void (end.current = ended));
  useEffect(() => {
    let gone = false;
    // Without the film there is still the picture, and every word is on the page.
    fetchFilm(`/crew/${of}.mp4`).then(
      (got) => gone || load(got),
      () => gone || load(null),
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
    // On its way. Whoever tapped sees the words meanwhile.
    if (src === undefined) return;
    let later: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      if (does === "creed") later = setTimeout(() => end.current?.(), READ_MS);
    };
    let gone = false;
    if (src === null) read();
    else {
      node.muted = does !== "creed";
      node.loop = does === "talk";
      node.currentTime = 0;
      node.play().catch(() => {
        if (gone) return;
        // A phone that allows no sound this late still shows it speaking, with the words.
        node.muted = true;
        node.play().catch(() => gone || read());
      });
    }
    return () => {
      gone = true;
      clearTimeout(later);
    };
  }, [does, src]);
  return (
    <video
      ref={film}
      src={src ?? undefined}
      poster={`/crew/${of}.webp`}
      playsInline
      preload="auto"
      aria-hidden="true"
      onEnded={() => end.current?.()}
    />
  );
}

type PitchProps = { app: DayApp; plan: Plan; begins: boolean; heard(isWelcome: boolean): void };
/**
 * Tap a planner, and it tells you what it believes in, and then its plan. `begins`: it tells you the plan in one breath
 * without a tap, because you have just been on the phone.
 */
export function Pitch({ app, plan, begins, heard }: PitchProps) {
  const [does, act] = useState<Does>("nod");
  const voice = useVoice();
  const aloud = app.talk?.aloud;
  /** The plan is on its way while the planner still says the first thing, so there is no gap between the two. */
  const next = useRef<Promise<ArrayBuffer>>(undefined);
  const isOn = does === "creed" || voice.state !== null;
  const isMine = useRef(false);
  useEffect(() => {
    if (!begins || !aloud || isMine.current) return;
    isMine.current = true;
    voice.say(() => aloud(plan.key, "pitch")).catch(() => {});
  }, [begins, aloud, plan.key, voice]);
  // Once is enough. A planner that takes this one's place before it is over begins again.
  const said = useRef(false);
  useEffect(() => {
    if (voice.state === "saying") said.current = isMine.current;
    else if (said.current && voice.state === null) {
      said.current = false;
      heard(true);
    }
  }, [voice.state, heard]);
  const stop = () => {
    said.current = false;
    heard(false);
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
