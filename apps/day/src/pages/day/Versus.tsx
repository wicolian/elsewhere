import { useEffect, useRef, useState } from "react";
import { lineTo, selfOf } from "../../../convex/talk/cast";
import { useVoice, type Voice } from "../../live/speech/useVoice";
import type { DayApp, Plan } from "../../live/types";
import { OnFilm, pitchOf, type Does } from "./Crew";
import { fetchFilm, isCalm } from "./films";
import { filmOf } from "./pitches";
import { timeFor, Words, type Saying } from "./Words";
import "./versus.css";

/** `words`: what it says for its plan. null: it is still at work. */
export type Speaker = {
  plan: Plan;
  words: string | null;
  /** What you get when you side with this one, in a few words. */
  gist: string | null;
};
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
  /** what is being said for the plan on the card */
  tells(now: Saying): void;
};
/** `to`: one line to the other one. */
type Turn = { key: string; says: "to" | "plan" };

/** What one of them is at when nobody hears it. */
function inSilence(words: string): Pick<Voice, "now" | "lasts" | "sound"> {
  const from = performance.now();
  return {
    now: () => (performance.now() - from) / 1000,
    lasts: () => timeFor(words),
    sound: () => null,
  };
}

/**
 * Two planners who believe the opposite. Each says so to the other in one line. Whoever you agree with makes your day, and tells
 * you how.
 * Nobody waits for them: the plan of our pick stands below, and can be kept while they still talk.
 */
export function Versus({ app, pair, sided, side, begins, heard, tells }: Props) {
  const voice = useVoice();
  const [isLoud, allow] = useState(begins);
  const [ours, theirs] = pair.map(({ plan }) => plan.key) as [string, string];
  const [turn, take] = useState<Turn | null>(() =>
    sided || (isCalm() && !begins) ? null : { key: ours, says: "to" },
  );
  /** How long the line to the other one takes, while it is said */
  const [lasts, time] = useState<number | null>(null);
  const [silent, hold] = useState<ReturnType<typeof inSilence>>();
  const words = pair.find(({ plan }) => plan.key === turn?.key)?.words ?? null;
  const facing = (key: string) => (key === ours ? theirs : ours);
  const line = turn && lineTo(turn.key, facing(turn.key));
  const isPlan = turn?.says === "plan";
  /** Whoever is still at work has nothing to say yet. The other one does not wait for that. */
  const isOn = !!turn && words !== null;

  const next = () => {
    if (turn?.says === "to" && turn.key === ours) return take({ key: theirs, says: "to" });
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
    const other = turn.key === ours ? theirs : ours;
    const get =
      turn.says === "plan" ? pitchOf(app, turn.key, words) : pitchOf(app, turn.key, line ?? "", other);
    voice.say(get).then(
      (isHeard) => gone || isHeard || allow(false),
      () => gone || allow(false),
    );
    return () => void (gone = true);
  }, [turn, words, line, isLoud, ours, theirs]);

  const spoke = useRef(false);
  useEffect(() => {
    if (voice.state === "saying") spoke.current = true;
    else if (voice.state === null && spoke.current) {
      spoke.current = false;
      now.current.next();
    }
  }, [voice.state]);

  // The line to the other one comes up under its face, and what it says for its plan on the card.
  const isSaying = voice.state === "saying";
  useEffect(() => {
    if (!isOn || (isLoud && !isSaying)) return;
    const { voice } = now.current;
    if (!isPlan) {
      time(isLoud ? voice.lasts() : timeFor(line ?? ""));
      return () => time(null);
    }
    tells({ says: words, lasts: isLoud ? voice.lasts() : timeFor(words) });
    const over = isLoud ? undefined : setTimeout(() => now.current.next(), timeFor(words) * 1000);
    return () => {
      clearTimeout(over);
      tells(null);
    };
  }, [isOn, isPlan, isLoud, isSaying, words, line, tells]);

  // On its way before anybody taps, so that it answers at once.
  const films = pair
    .flatMap(({ plan: { key }, words }) =>
      [lineTo(key, facing(key)), words].map((say) => say && filmOf(key, say)),
    )
    .join();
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
            onClick={() => start(sided ?? ours, sided ? "plan" : "to", true)}
          >
            {sided ? "Hear the plan" : "Hear them"}
          </button>
        )}
      </header>
      {pair.map(({ plan, words, gist }) => {
        const isMine = isOn && turn.key === plan.key;
        const isNod = isMine && !isLoud && !isPlan;
        const self = selfOf(plan.key)!;
        const says =
          (sided && (plan.key === sided ? self.picked : self.passed)) ||
          lineTo(plan.key, facing(plan.key)) ||
          self.creed;
        return (
          <button
            key={plan.key}
            type="button"
            className={"side" + (isMine ? " speaks" : "") + (words === null ? " working" : "")}
            aria-pressed={plan.key === sided}
            aria-label={`Side with ${plan.name}: ${[says, gist].filter(Boolean).join(" ")}`}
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
              filmed={isMine ? filmOf(plan.key, (isPlan ? words : line) ?? "") : null}
            />
            <span className="claim" aria-hidden="true">
              <b>{plan.name}</b>
              <span>
                {(words === null && plan.doing) || (
                  <Words says={says} lasts={isMine && !isPlan ? lasts : null} />
                )}
              </span>
              {words !== null && gist && <small>{gist}</small>}
            </span>
          </button>
        );
      })}
    </section>
  );
}
