import { useMutation, useQuery } from "convex/react";
import { problems, type Day } from "day-rules";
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
import { viewOf } from "../town/view";
import { Header } from "../ui/Header";
import { Notice } from "../ui/Notice";
import { Pins, thingPins } from "../ui/Pins";
import { TownPrint } from "../ui/TownPrint";
import { midnightOf } from "../ui/when";
import { EXAMPLES, useTyping } from "./new/examples";
import { Words } from "./new/Words";
import type { Built } from "./DayRoute";

/** What another page hands over: words, whether to start at once, and the day these words replace. */
export type Given = { said?: string; start?: boolean; instead?: string };

/** From this hour on you probably mean tomorrow. */
const EVENING = 20;
/** The town waits for a pause or the end of a part, so it does not build a house for every letter. */
const PAUSE_MS = 280;
const PART = /[,.;!\n]\s*$/;
const NOTES = 3;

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
  const box = useRef<HTMLTextAreaElement>(null);

  const later = picked ?? dayIn(text) ?? (new Date().getHours() >= EVENING ? 1 : 0);
  const midnight = midnightOf(later);
  const { day, marks, notes } = useMemo(() => understand(text, blank(midnight)), [text, midnight]);
  const calm = useCalm(
    useMemo(() => ({ day, notes }), [day, notes]),
    PART.test(text) ? 0 : PAUSE_MS,
  );

  const start = useMutation(api.days.start);
  const tell = useMutation(api.words.read.intoDay);
  const forget = useMutation(api.days.forget);
  const helped = useQuery(api.words.read.helped);
  const build = async () => {
    if (building || !text.trim()) return;
    if (!day.things.length && helped === false) {
      setEarly(true);
      return box.current?.focus();
    }
    stop();
    setBuilding(true);
    const who = { visitor: visitor() };
    try {
      const id = await start({ ...who, midnight });
      reached("typed a day");
      await tell({ day: id, text, ...who });
      if (given?.instead) await forget({ day: given.instead as typeof id, ...who }).catch(() => null); // it is gone already
      // Going back should show the words again, and not make another day of them.
      go("/new", { replace: true, state: { said: text } satisfies Given });
      go(`/day/${id}`, { state: { said: text, meanwhile: day } satisfies Built });
    } catch (error) {
      setProblem(sentence(error));
      setBuilding(false);
    }
  };

  const { type, stop } = useTyping(setText);
  const voice = useQuery(api.voice.on);
  const { possible: calendar } = useService("calendar");
  const before = useRef("");
  const speech = useSpeech((said) => setText([before.current, said].filter(Boolean).join(" ")), setProblem);
  const write = (next: string) => {
    stop();
    if (speech.on) speech.stop();
    setText(next);
  };

  const started = useRef(false);
  useEffect(() => {
    if (!given?.start || started.current) return;
    started.current = true;
    void build();
  });

  return (
    <div className="day new">
      <Header />
      <main>
        <div className="say">
          <h1>What's on {later ? "tomorrow" : "today"}?</h1>
          <button type="button" className="quiet" onClick={() => setPicked(later ? 0 : 1)}>
            {later ? "I mean today" : "I mean tomorrow"}
          </button>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void build();
          }}
        >
          <Words {...{ text, marks, write, box }} done={() => void build()}>
            {early && !day.things.length && (
              <p>
                There is no day in that yet. Say what is on and when, like "stand-up at 9, lunch with Sam at
                1".
              </p>
            )}
            {calm.notes.slice(0, NOTES).map(({ says, guess }) => (
              <p key={says} className={guess ? "guess" : ""}>
                {says}
              </p>
            ))}
          </Words>
          <div className="acts">
            <button type="submit" className="go" disabled={building || !text.trim()}>
              {building ? "Building it" : "Build my day"}
            </button>
            {voice && (
              <button
                type="button"
                className={`go no ${speech.on ? "on" : ""}`}
                onClick={() => {
                  stop();
                  if (speech.on) return speech.stop();
                  before.current = text.trim();
                  void speech.start();
                }}
              >
                {speech.on ? "Stop listening" : "Say it instead"}
              </button>
            )}
            {calendar && (
              <Link href={`/calendar?for=${later ? "tomorrow" : "today"}`} className="go no">
                Bring in my calendar
              </Link>
            )}
            <p className="tries">
              Or watch one:
              {EXAMPLES.map(({ name, says }) => (
                <button
                  key={name}
                  type="button"
                  className="quiet"
                  onClick={() => {
                    if (speech.on) speech.stop();
                    type(says);
                  }}
                >
                  {name}
                </button>
              ))}
            </p>
          </div>
        </form>
        <Preview day={calm.day} />
      </main>
      <Notice says={problem} close={() => setProblem(null)} />
    </div>
  );
}

function Preview({ day }: { day: Day }) {
  const found = useMemo(() => problems(day), [day]);
  const view = useMemo(() => viewOf(day, { found }), [day, found]);
  const trouble = new Set(found.flatMap((problem) => problem.things));
  const label = day.things.length
    ? `Your day as a road through a town, with ${day.things.length} stops so far.`
    : "An empty road. Your day will be built along it.";
  return (
    <TownPrint id="real" view={view} fade={0.16} className="town" label={label}>
      <Pins print="real" pins={thingPins(day, trouble)} />
    </TownPrint>
  );
}

/** Which day somebody is talking about, when they say so. */
function dayIn(text: string): 0 | 1 | null {
  if (/\btomorrow\b/i.test(text)) return 1;
  return /\b(today|tonight|this (morning|afternoon|evening))\b/i.test(text) ? 0 : null;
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
