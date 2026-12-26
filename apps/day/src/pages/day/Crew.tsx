import { TEMPERS, type TemperKey } from "day-rules";
import { useCallback, useEffect, useRef, useState } from "react";
import { CAST } from "../../../convex/talk/cast";
import { useVoice, type Voice } from "../../live/speech/useVoice";
import type { DayApp, Plan } from "../../live/types";
import { fetchFilm, isCalm } from "./films";
import { keepUp, moveLips } from "./lips";
import { filmOf } from "./pitches";
import { timeFor, type Saying } from "./Words";

/** What each planner believes in, word for word as on its film. True of every plan it makes. */
export const CREED = Object.fromEntries(TEMPERS.map(({ key }) => [key, CAST[key].creed])) as Record<
  TemperKey,
  string
>;

/** Time to read a creed when nobody says it. */
const READ_MS = 3400;

/** The face of a planner, small, next to its name. */
export const Mugshot = ({ of }: { of: string }) => (
  <img className="mugshot" src={`/crew/${of}-s.webp`} alt="" width="128" height="128" />
);

/** `nod`: moves once, without a sound. `creed`: says it out loud. `talk`: its mouth moves for as long as another voice lasts. */
export type Does = "nod" | "creed" | "talk" | null;
type OnFilmProps = {
  of: string;
  does: Does;
  ended?(): void;
  /** Whose words go with `talk` */
  voice?: Pick<Voice, "now" | "sound">;
  /** It was filmed saying these very words. */
  filmed?: string | null;
};
export function OnFilm({ of, does, ended, voice, filmed }: OnFilmProps) {
  const film = useRef<HTMLVideoElement>(null);
  const isFilmed = does === "talk" && !!filmed;
  const path = isFilmed ? filmed : `/crew/${of}.mp4`;
  /** src null: the film did not come. */
  const [got, load] = useState<{ path: string; src: string | null }>();
  const src = got?.path === path ? got.src : undefined;
  const now = useRef({ ended, voice });
  useEffect(() => void (now.current = { ended, voice }));
  useEffect(() => {
    let gone = false;
    // Without the film there is still the picture, and every word is on the page.
    fetchFilm(path).then(
      (src) => gone || load({ path, src }),
      () => gone || load({ path, src: null }),
    );
    return () => void (gone = true);
  }, [path]);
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
      if (does !== "talk") later = setTimeout(() => now.current.ended?.(), READ_MS);
    };
    let gone = false;
    let still: (() => void) | undefined;
    if (src === null) read();
    else {
      const says = does === "talk" ? now.current.voice : undefined;
      node.muted = does !== "creed";
      node.loop = does === "talk" && !isFilmed;
      node.currentTime = (isFilmed && says?.now()) || 0;
      if (says) still = (isFilmed ? keepUp : moveLips)(node, says);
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
      still?.();
    };
  }, [does, src, isFilmed]);
  return (
    <video
      ref={film}
      src={src ?? undefined}
      poster={`/crew/${of}.webp`}
      playsInline
      preload="auto"
      aria-hidden="true"
      onEnded={() => now.current.ended?.()}
    />
  );
}

type PitchProps = {
  app: DayApp;
  plan: Plan;
  /** What it says for its plan. null: it is still at work */
  words: string | null;
  begins: boolean;
  heard(isWelcome: boolean): void;
  /** The words it is at, for the card next to it */
  tells(now: Saying): void;
};
/**
 * How to get a planner to say its plan, or its line to another one: from its film when it was filmed with these very words, or
 * else made on the spot.
 */
export function pitchOf(
  app: DayApp,
  planner: string,
  words: string,
  to?: string,
): () => Promise<ArrayBuffer | Blob> {
  const aloud = app.talk?.aloud;
  const made = () =>
    aloud ? aloud(planner, to ? "to" : "pitch", to) : Promise.reject(new Error("no voice"));
  const filmed = filmOf(planner, words);
  if (!filmed) return made;
  return () =>
    fetchFilm(filmed)
      .then((film) => fetch(film))
      .then((got) => got.blob())
      .catch(made);
}
/**
 * Tap a planner, and it tells you what it believes in, and then its plan. `begins`: it tells you the plan
 * without a tap, because you have just been on the phone.
 */
export function Pitch({ app, plan, words, begins, heard, tells }: PitchProps) {
  const [does, act] = useState<Does>("nod");
  const voice = useVoice();
  const aloud = app.talk?.aloud;
  /** The plan is on its way while the planner still says the first thing, so there is no gap between the two. */
  const next = useRef<Promise<ArrayBuffer | Blob>>(undefined);
  const filmed = words && filmOf(plan.key, words);
  const canSpeak = !!aloud || !!filmed;
  const get = useCallback(() => pitchOf(app, plan.key, words ?? "")(), [app, plan.key, words]);
  useEffect(() => void (filmed && fetchFilm(filmed).catch(() => {})), [filmed]);
  const isOn = does === "creed" || voice.state !== null;
  const isSaying = voice.state === "saying";
  const at = useRef(voice);
  at.current = voice;
  useEffect(() => {
    const creed = CREED[plan.key as TemperKey];
    if (does === "creed") tells({ says: creed, lasts: timeFor(creed) });
    else if (isSaying && words) tells({ says: words, lasts: at.current.lasts() });
    return () => tells(null);
  }, [does, isSaying, words, tells, plan.key]);
  const isMine = useRef(false);
  useEffect(() => {
    if (!begins || !canSpeak || !words || isMine.current) return;
    isMine.current = true;
    voice.say(get).catch(() => {});
  }, [begins, canSpeak, words, get, voice]);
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
    next.current = canSpeak ? get() : undefined;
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
      data-words={words}
      aria-label={isOn ? "Stop" : `Hear ${plan.name}`}
      onClick={isOn ? stop : start}
    >
      <OnFilm of={plan.key} does={isSaying ? "talk" : does} ended={go} voice={voice} filmed={filmed} />
      <span aria-hidden="true">{isOn ? "Stop" : "Hear me out"}</span>
    </button>
  );
}
