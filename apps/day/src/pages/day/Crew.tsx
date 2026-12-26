import type { TemperKey } from "day-rules";
import { useCallback, useEffect, useRef, useState } from "react";
import { useVoice, type Voice } from "../../live/speech/useVoice";
import type { DayApp, Plan } from "../../live/types";
import { fetchFilm, isCalm } from "./films";
import { keepUp, moveLips } from "./lips";
import { filmOf } from "./pitches";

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
  /** Its plan in one breath */
  words: string | null;
  begins: boolean;
  heard(isWelcome: boolean): void;
  /** Which line of the card it is at */
  tells(part: Part): void;
};
/** A line of the card. The labels are those of `reasons`. */
export type Part = "creed" | "decision" | "Changes" | "Not today" | "Works if" | null;
/** The plan in one breath, sentence by sentence. */
function sentencesAt(words: string, share: number) {
  const all = words.split(/(?<=\.) /);
  let left = share * words.length;
  const at = all.findIndex((one) => (left -= one.length + 1) < 0);
  return { at, says: all[at] ?? all.at(-1)! };
}
export const sentenceAt = (words: string, share: number) => sentencesAt(words, share).says;
/** The line of the card that says the same. */
export function partAt(words: string, share: number): Part {
  const { at, says } = sentencesAt(words, share);
  if (says.startsWith("Not today")) return "Not today";
  if (says.startsWith("It works if")) return "Works if";
  return at === 0 ? null : at === 1 ? "decision" : "Changes";
}
/** How to get a planner to say its plan: from its film when it was filmed with these very words, or else made on the spot. */
export function pitchOf(app: DayApp, planner: string, words: string): () => Promise<ArrayBuffer | Blob> {
  const aloud = app.talk?.aloud;
  const made = () => (aloud ? aloud(planner, "pitch") : Promise.reject(new Error("no voice")));
  const filmed = filmOf(planner, words);
  if (!filmed) return made;
  return () =>
    fetchFilm(filmed)
      .then((film) => fetch(film))
      .then((got) => got.blob())
      .catch(made);
}
/**
 * Tap a planner, and it tells you what it believes in, and then its plan. `begins`: it tells you the plan in one breath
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
    if (does === "creed") tells("creed");
    if (!isSaying || !words) return () => tells(null);
    const look = () => tells(partAt(words, at.current.now() / at.current.lasts()));
    look();
    const id = setInterval(look, 120);
    return () => {
      clearInterval(id);
      tells(null);
    };
  }, [does, isSaying, words, tells]);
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
