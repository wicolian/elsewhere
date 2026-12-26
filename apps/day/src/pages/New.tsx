import { useMutation, useQuery } from "convex/react";
import { isSoon } from "day-rules";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useHistoryState } from "wouter/use-browser-location";
import { api } from "../../convex/_generated/api";
import { sentence } from "../live/problem";
import { useSpeech } from "../live/speech/useSpeech";
import { useService } from "../live/calendar";
import { blank, understand } from "../live/understand";
import { visitor } from "../live/visitor";
import { reached } from "../site/count";
import { useTitle } from "../site/title";
import { Header } from "../ui/Header";
import { Microphone } from "../ui/Microphone";
import { Notice } from "../ui/Notice";
import { midnightOf } from "../ui/when";
import { dayFor, EXAMPLES, useTyping } from "./new/examples";
import { More } from "./new/More";
import { Words } from "./new/Words";
import { without, withLength } from "./new/edits";
import { Preview, Town } from "./new/Preview";
import { Prompt } from "./new/Prompt";
import { Troubles } from "./new/Troubles";
import "./new/compose.css";
import type { Built } from "./DayRoute";

/** What another page hands over: words, whether to start at once, and the day these words replace. */
export type Given = { said?: string; start?: boolean; instead?: string };

/** From this hour on you probably mean tomorrow. */
const EVENING = 20;
/** And from this one on when half of what you typed would be over already: a dentist at 11:30, typed at 3. */
const AFTERNOON = 13;
/** The scene waits for a pause or the end of a part, so it does not build a house for every letter. */
const PAUSE_MS = 280;
const PART = /[,.;!\n]\s*$/;

/** Type or say your day, and it is built while you do. */
export function New() {
  useTitle("Your day");
  const given = useHistoryState<Given | null>();
  const [, go] = useLocation();
  const [text, setText] = useState(given?.said ?? "");
  const [picked, setPicked] = useState<number | null>(null);
  const [building, setBuilding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** They pressed the button, and there was no day in the words yet. */
  const [early, setEarly] = useState(false);
  /** The words that were not enough for a day when they pressed the button. */
  const [asked, setAsked] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const later = useMemo(() => picked ?? dayIn(text) ?? guess(text), [picked, text]);
  const midnight = midnightOf(later);
  const helped = useQuery(api.words.read.helped);
  const { day, shown, marks, notes, open, troubles, lengths, needsMore } = useMemo(
    () => understand(text, blank(midnight), helped),
    [text, midnight, helped],
  );
  const calm = useCalm(
    useMemo(
      () => ({ text, day: shown, notes, open, troubles, lengths, needsMore }),
      [text, shown, notes, open, troubles, lengths, needsMore],
    ),
    PART.test(text) ? 0 : PAUSE_MS,
  );

  /** Whatever they go on with, or we make up, comes after their own words. */
  const lead = `${calm.text.trim().replace(/[\s,.;!?]+$/, "")}. `;
  const madeUp = useMemo(
    () =>
      // Half a day of their own and a made-up one would not go together.
      calm.needsMore && !(calm.day.things.length && calm.troubles.length)
        ? dayFor(lead, (said) => understand(said, blank(midnightOf(picked ?? dayIn(said) ?? guess(said)))))
        : null,
    [calm, lead, picked],
  );

  const start = useMutation(api.days.start);
  const tell = useMutation(api.words.read.intoDay);
  const forget = useMutation(api.days.forget);
  const build = async () => {
    if (building || !text.trim()) return;
    if (!day.things.length && helped === false && !needsMore) {
      setEarly(true);
      return box.current?.focus();
    }
    // Only bad news: there is nothing to build yet. When they have said more since, and we still see no day in it, whoever
    // reads more carefully may.
    if (!day.things.length && needsMore && (asked === null || asked === text || helped === false)) {
      const said = `${text.trim().replace(/[\s,.;!?]+$/, "")}. `;
      write(said);
      setAsked(said);
      return box.current?.focus();
    }
    stop();
    if (speech.on) speech.stop();
    setBuilding(true);
    const who = { visitor: visitor() };
    try {
      const id = await start({ ...who, midnight });
      reached("typed a day");
      await tell({ day: id, text, ...who });
      if (given?.instead) await forget({ day: given.instead as typeof id, ...who }).catch(() => null); // it is gone already
      // Going back should show the words again, and not make another day of them.
      go("/new", { replace: true, state: { said: text } satisfies Given });
      go(`/day/${id}`, { state: { said: text, meanwhile: shown } satisfies Built });
    } catch (error) {
      setProblem(sentence(error));
      setBuilding(false);
    }
  };

  const { type, stop } = useTyping(setText);
  const voice = useQuery(api.voice.on);
  const { possible: calendar } = useService("calendar");
  const before = useRef<string | null>(null);
  const speech = useSpeech((said) => {
    // A final transcript can arrive after the visitor has started typing again.
    if (before.current !== null) setText([before.current, said].filter(Boolean).join(" "));
  }, setProblem);
  const write = (next: string) => {
    stop();
    before.current = null;
    if (speech.on) speech.stop();
    setText(next);
  };

  /** What stands on the screen may be a moment behind the words, and then it points at the wrong ones. */
  const change = (next: () => string) => {
    if (calm.text === text) write(next());
  };

  const started = useRef(false);
  useEffect(() => {
    if (!given?.start || started.current) return;
    started.current = true;
    void build();
  });

  return (
    <div className="day-compose">
      <Header />
      <main>
        <div className="compose-when">
          <h1>What's on {later ? "tomorrow" : "today"}?</h1>
          <button
            type="button"
            className="quiet"
            disabled={building}
            onClick={() => setPicked(later ? 0 : 1)}
          >
            {later ? "I mean today" : "I mean tomorrow"}
          </button>
        </div>
        <Town day={calm.day} />
        <form
          aria-busy={building}
          onSubmit={(event) => {
            event.preventDefault();
            void build();
          }}
        >
          <div className="compose-box">
            <Words {...{ text, marks, write, box }} disabled={building} done={() => void build()}>
              <Prompt
                early={early && !day.things.length && !needsMore}
                // How late the train is can wait until there is something to be late for.
                notes={calm.needsMore && !calm.day.things.length ? [] : calm.notes}
              />
            </Words>
            <Troubles
              text={calm.text}
              // What hits nothing yet is what we ask about.
              troubles={
                calm.needsMore
                  ? calm.troubles.filter(({ acts }) => acts && !!calm.day.things.length)
                  : calm.troubles
              }
              disabled={building}
              mend={({ from, to }) => {
                if (calm.text !== text) return;
                stop();
                box.current?.focus();
                box.current?.setSelectionRange(from, to);
              }}
              remove={(one) => change(() => without(text, one))}
            />
            {calm.needsMore && (
              <More
                key={asked}
                isAsked={asked === text}
                disabled={building}
                {...(madeUp && { makeUp: () => calm.text === text && type(madeUp, lead) })}
              />
            )}
            <div className="compose-actions">
              {voice && (
                <button
                  type="button"
                  className="quiet speak"
                  aria-pressed={speech.on}
                  disabled={building}
                  onClick={() => {
                    stop();
                    if (speech.on) return speech.stop();
                    before.current = text.trim();
                    void speech.start();
                  }}
                >
                  <Microphone />
                  {speech.on ? "Stop listening" : "Say it instead"}
                </button>
              )}
              {calendar && !building && (
                <Link href={`/calendar?for=${later ? "tomorrow" : "today"}`} className="quiet calendar">
                  Bring in my calendar
                </Link>
              )}
              <button type="submit" className="go" disabled={building || !text.trim()}>
                {building ? "Building it" : "Build my day"}
              </button>
            </div>
          </div>
          <Preview
            day={calm.day}
            open={calm.open}
            lengths={calm.lengths}
            disabled={building}
            pick={(length, says) => change(() => withLength(text, length, says))}
          />
          {/* An example takes the place of their words, so with a trouble of their own they get a day to go with it. */}
          {!(calm.needsMore && madeUp) && (
            <div className="compose-examples">
              <span>Try an example</span>
              {EXAMPLES.map(({ name, day, broke }) => (
                <button
                  key={name}
                  type="button"
                  className="quiet"
                  disabled={building}
                  onClick={() => {
                    before.current = null;
                    if (speech.on) speech.stop();
                    setEarly(false);
                    type(`${day} ${broke}`);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </form>
      </main>
      <Notice says={problem} close={() => setProblem(null)} />
    </div>
  );
}

/** Which day somebody is talking about, when they say so. */
function dayIn(text: string): 0 | 1 | null {
  if (/\btomorrow\b/i.test(text)) return 1;
  return isSoon(text) || /\b(today|tonight|this (morning|afternoon|evening))\b/i.test(text) ? 0 : null;
}

/** Which day they mean when they don't say. */
function guess(text: string): 0 | 1 {
  const hour = new Date().getHours();
  if (hour >= EVENING) return 1;
  if (hour < AFTERNOON) return 0;
  const { things, minute } = understand(text, blank(midnightOf(0))).day;
  return things.length && things.filter(({ end }) => end <= minute).length * 2 >= things.length ? 1 : 0;
}

/** The last value that stayed the same for this long. */
function useCalm<T>(value: T, ms: number): T {
  const [calm, setCalm] = useState(value);
  useEffect(() => {
    const settled = setTimeout(() => setCalm(value), ms);
    return () => clearTimeout(settled);
  }, [value, ms]);
  return calm;
}
