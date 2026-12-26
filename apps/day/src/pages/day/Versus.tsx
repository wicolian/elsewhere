import { useEffect, useRef, useState } from "react";
import { useVoice, type Voice } from "../../live/speech/useVoice";
import type { DayApp, Plan } from "../../live/types";
import { creedOf, OnFilm, partAt, pitchOf, sentenceAt, type Does, type Part } from "./Crew";
import { fetchFilm, isCalm } from "./films";
import { filmOf } from "./pitches";
import "./versus.css";

/** `words`: its plan in one breath. null: it is still at work. */
export type Speaker = { plan: Plan; words: string | null };
type Props = {
  app: DayApp;
  /** our pick, and whoever believes the opposite */
  pair: [Speaker, Speaker];
  /** whom they agree with. undefined: with nobody yet */
  sided: string | undefined;
  side(key: string): void;
  /** They may speak out loud without a tap, because you have just been on the phone. */
  begins: boolean;
  heard(isWelcome: boolean): void;
  /** which line of the card is being said */
  tells(part: Part): void;
};
type Turn = { key: string; says: "creed" | "plan" };

/** What one of them is at when nobody hears it: as fast as they speak in their films. */
const LETTER_S = 0.085;
function inSilence(words: string): Pick<Voice, "now" | "lasts" | "sound"> {
  const from = performance.now();
  return {
    now: () => (performance.now() - from) / 1000,
    lasts: () => words.length * LETTER_S,
    sound: () => null,
  };
}

/**
 * Two planners who believe the opposite, one after the other. Whoever you agree with makes your day, and tells you how.
 * Nobody waits for them: the plan of our pick stands below, and can be kept while they still talk.
 */
export function Versus({ app, pair, sided, side, begins, heard, tells }: Props) {
  const voice = useVoice();
  const [isLoud, allow] = useState(begins);
  const [ours, theirs] = pair.map(({ plan }) => plan.key) as [string, string];
  const [turn, take] = useState<Turn | null>(() =>
    sided || (isCalm() && !begins) ? null : { key: ours, says: "creed" },
  );
  const [sentence, show] = useState<string | null>(null);
  const [silent, hold] = useState<ReturnType<typeof inSilence>>();
  const words = pair.find(({ plan }) => plan.key === turn?.key)?.words ?? null;
  const isPlan = turn?.says === "plan";
  /** Whoever is still at work has nothing to say yet. The other one does not wait for that. */
  const isOn = !!turn && words !== null;

  const next = () => {
    if (turn?.says === "creed" && turn.key === ours) return take({ key: theirs, says: "creed" });
    take(null);
    if (isLoud) heard(true);
  };
  const now = useRef({ voice, next, app });
  useEffect(() => void (now.current = { voice, next, app }));

  // Out loud, or without a sound when there is none to be had.
  useEffect(() => {
    if (!turn || words === null) return;
    if (!isLoud) {
      if (turn.says === "plan") hold(inSilence(words));
      return;
    }
    let gone = false;
    const { app, voice } = now.current;
    const get =
      turn.says === "plan"
        ? pitchOf(app, turn.key, words)
        : () =>
            fetchFilm(`/crew/${turn.key}.mp4`)
              .then((film) => fetch(film))
              .then((got) => got.blob());
    voice.say(get).then(
      (isHeard) => gone || isHeard || allow(false),
      () => gone || allow(false),
    );
    return () => void (gone = true);
  }, [turn, words, isLoud]);

  const spoke = useRef(false);
  useEffect(() => {
    if (voice.state === "saying") spoke.current = true;
    else if (voice.state === null && spoke.current) {
      spoke.current = false;
      now.current.next();
    }
  }, [voice.state]);

  // While one tells its plan, the words under its face are the ones it says, and the card shows the same line.
  useEffect(() => {
    if (!isPlan || words === null) return;
    const look = () => {
      const clock = isLoud ? now.current.voice : silent;
      if (!clock) return;
      const share = clock.now() / clock.lasts();
      if (!isLoud && share >= 1) return now.current.next();
      show(sentenceAt(words, share));
      tells(partAt(words, share));
    };
    look();
    const every = setInterval(look, 120);
    return () => {
      clearInterval(every);
      show(null);
      tells(null);
    };
  }, [isPlan, words, isLoud, silent, tells]);

  // On its way before anybody taps, so that it answers at once.
  const films = pair.map(({ plan, words }) => words && filmOf(plan.key, words)).join();
  useEffect(() => {
    for (const film of films.split(",")) if (film) fetchFilm(film).catch(() => {});
  }, [films]);

  const quiet = () => {
    spoke.current = false;
    voice.hush();
    take(null);
  };
  const start = (key: string, says: Turn["says"], loud: boolean) => {
    spoke.current = false;
    if (loud) voice.ready();
    hold(undefined);
    allow(loud);
    take(!loud && isCalm() ? null : { key, says });
  };
  const does = (key: string): Does => {
    if (!isOn || turn.key !== key) return null;
    if (isLoud) return voice.state === "saying" ? "talk" : null;
    return isPlan ? (silent ? "talk" : null) : "nod";
  };
  const friend = pair.find(({ plan }) => plan.key === sided)?.plan;
  return (
    <section className={"versus" + (isOn ? " talking" : "")} aria-labelledby="versus">
      <header>
        <h2 id="versus" aria-live="polite">
          {friend ? `You side with “${friend.name}”.` : "These two disagree. Who is right?"}
        </h2>
        {turn && isLoud ? (
          <button
            type="button"
            className="quiet"
            onClick={() => {
              quiet();
              allow(false);
              heard(false);
            }}
          >
            Stop
          </button>
        ) : (
          <button
            type="button"
            className="quiet"
            onClick={() => start(sided ?? ours, sided ? "plan" : "creed", true)}
          >
            {sided ? "Hear the plan" : "Hear them"}
          </button>
        )}
      </header>
      {pair.map(({ plan, words }) => {
        const isMine = isOn && turn.key === plan.key;
        const isNod = isMine && !isLoud && !isPlan;
        return (
          <button
            key={plan.key}
            type="button"
            className={"side" + (isMine ? " speaks" : "") + (words === null ? " working" : "")}
            aria-pressed={plan.key === sided}
            aria-label={`Side with ${plan.name}: ${creedOf(plan.key)}`}
            disabled={words === null}
            onClick={() => {
              if (isLoud) heard(true);
              side(plan.key);
              start(plan.key, "plan", isLoud);
            }}
          >
            <OnFilm
              of={plan.key}
              does={does(plan.key)}
              {...(isNod ? { ended: next } : {})}
              voice={isLoud || !silent ? voice : silent}
              filmed={isMine && isPlan ? words && filmOf(plan.key, words) : `/crew/${plan.key}.mp4`}
            />
            <span className="claim" aria-hidden="true">
              <b>{plan.name}</b>
              <span>{(words === null && plan.doing) || (isMine && sentence) || creedOf(plan.key)}</span>
            </span>
          </button>
        );
      })}
    </section>
  );
}
