import { useMutation } from "convex/react";
import { SAMPLES, type Day, type Sample } from "day-rules";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams, useSearch } from "wouter";
import { useHistoryState } from "wouter/use-browser-location";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { server } from "../live/account";
import type { Brought } from "../live/calendar";
import { useLiveDay } from "../live/day";
import { sentence } from "../live/problem";
import { useLocalDay } from "../live/local";
import type { DayApp, DayState } from "../live/types";
import { visitor } from "../live/visitor";
import { asked } from "../site/watch";
import { reached } from "../site/count";
import { useTitle } from "../site/title";
import { Notice } from "../ui/Notice";
import { DayPage } from "./Day";
import { useCall, type Calling } from "./day/Call";
import { EIGHT } from "./day/see";
import type { Given } from "./New";

/**
 * `/demo` makes a fresh sample day and becomes `/day/:id`, on the same screen. It begins with the call from school.
 * `?broke=fever&see=ask` comes to one plan after it, `?who=student` with somebody else's day.
 */
export function DayRoute() {
  useTitle("Your day");
  const { id } = useParams<{ id?: string }>();
  const search = new URLSearchParams(useSearch());
  // Read once: the address changes as soon as the day has one of its own.
  // Every way in begins with the call from school. Once a day is there, "Start over" asks what went wrong instead.
  const [isPlain] = useState(() => !id && !["broke", "see", "who"].some((one) => search.has(one)));
  const [wanted] = useState(() => ({
    broke: isPlain ? "fever" : search.get("broke"),
    see: isPlain ? EIGHT : search.get("see"),
    sample: SAMPLES.find((one) => one.key === search.get("who")) ?? SAMPLES[0]!,
  }));
  const share = search.get("share");
  return server && !(import.meta.env.DEV && search.has("local") && !id) ? (
    <OnServer id={id} share={share} {...wanted} />
  ) : (
    <Local {...wanted} />
  );
}
const Local = (wanted: Wanted) => <InBrowser {...wanted} call={useCall(isCall(wanted))} />;

/** What the page where you type hands over: your words, and the day your browser already made of them. */
export type Built = { said: string; meanwhile: Day };
/** Everything a page before this one can hand over. A calendar says what stayed behind, and who was in it. */
export type Arrival = Partial<Built> & { brought?: Brought };

type Wanted = { broke: string | null; see: string | null; sample: Sample };

type AloneProps = Wanted & { call: Calling; other?(sample: string): void };

const isCall = ({ broke, see, sample }: Wanted) =>
  broke === "fever" && see !== null && sample.key === "parent";

function InBrowser({ broke, see, sample, call, other }: AloneProps) {
  const app = useLocalDay({ sample, broke, solved: see !== null });
  return <DayPage app={app} call={call} {...(other ? { other } : {})} />;
}

/** A sample that takes longer than this to come is not waited for. */
const PATIENCE_MS = 8_000;
const ALONE = "Our server is busy, so this day lives in your browser only.";

function OnServer({ id, share, ...first }: Wanted & { id: string | undefined; share: string | null }) {
  const [, go] = useLocation();
  const [sample, setSample] = useState(first.sample);
  const [problem, setProblem] = useState<string | null>(null);
  const start = useMutation(api.days.start);
  const shock = useMutation(api.shocks.sample);
  const solve = useMutation(api.ask.start);
  const arrival = useRef<Wanted | null>(first);

  /** The server has no day for us, so the browser plays this sample on its own. */
  const [alone, setAlone] = useState<Wanted | null>(null);
  const making = useRef(false);
  useEffect(() => {
    if (id || alone || making.current) return;
    making.current = true;
    const { broke = null, see = null } = arrival.current ?? {};
    arrival.current = null;
    const who = { visitor: visitor() };
    let isLate = false;
    const giveUp = () => {
      isLate = true;
      making.current = false;
      setAlone({ broke, see, sample });
      setProblem(ALONE);
    };
    const patience = setTimeout(giveUp, PATIENCE_MS);
    (async () => {
      const day = await start({ ...who, sample: sample.key });
      reached("opened a sample day", { sample: sample.key });
      if (isLate) return;
      clearTimeout(patience);
      if (broke) await shock({ day, shock: broke, ...who });
      if (broke && see) {
        asked();
        reached("asked for eight");
        await solve({ day, ...who });
      }
      making.current = false;
      go(`/day/${day}${broke && see ? `?see=${see}` : ""}`, { replace: true });
    })().catch(() => {
      clearTimeout(patience);
      if (!isLate) giveUp();
    });
  }, [id, alone, sample, start, shock, solve, go]);

  // The words and the town are there at once. The day behind them follows a moment later.
  const built = useHistoryState<Arrival | null>();
  const meanwhile = useMemo((): DayState | undefined => {
    const blank = {
      ...{ id: "", midnight: null, mine: true, letters: [], unsure: [], questions: [], choice: null },
      ...{ shared: false, from: null, yours: [] },
    };
    // With its own id: it is that very day, as far as we have read it, and not one that is still to come.
    if (id) return built?.meanwhile && { ...blank, id, day: built.meanwhile, sample: null, reading: true };
    const { key, name, says, day } = sample;
    return { ...blank, day, sample: { key, name, says, shocks: [] }, reading: false };
  }, [id, sample, built]);
  // The sample begins with a phone call. The eight are already at work while it rings.
  const call = useCall(isCall(first) && !id);
  const app = useLiveDay({
    id: (id as Id<"days"> | undefined) ?? null,
    share,
    tell: setProblem,
    restart: () => go(app.state?.sample ? "/demo" : "/new"),
    said: built?.said ?? null,
    rephrase: built?.said
      ? () => go("/new", { state: { said: built.said!, instead: id! } satisfies Given })
      : null,
    ...(meanwhile ? { meanwhile } : {}),
    brought: built?.brought ?? null,
  });
  // A reload brings back what a page handed over. Once the day itself has been read, a guess from before it is only wrong.
  const isRead = !!built?.meanwhile && !!app.state?.id && !app.state.reading;
  useEffect(() => {
    if (!isRead) return;
    const { meanwhile: _, ...rest } = built!;
    go(location.pathname + location.search, { replace: true, state: rest });
  }, [isRead, built, go]);
  // "Change what I said" opens the day with everything they said since, not only with how it began.
  const remember = async (text: string, isIn: boolean) => {
    if (!isIn || !built?.said) return isIn;
    const said = `${built.said.trim().replace(/[.!?]?$/, ".")} ${text.trim()}`;
    go(location.pathname + location.search, { replace: true, state: { ...built, said } });
    return isIn;
  };
  const tell: DayApp["tell"] = async (text, answers) => remember(text, await app.tell(text, answers));
  const add: DayApp["add"] = async (text) => remember(text, await app.add(text));
  const other = (key: string) => {
    setSample(SAMPLES.find((one) => one.key === key)!);
    setAlone(null);
    go("/demo");
  };
  return (
    <>
      {/* Nobody is cut off in the middle of a sentence. */}
      {alone && call.at !== "talks" ? (
        <InBrowser {...alone} call={call} other={other} />
      ) : (
        <DayPage app={{ ...app, tell, add }} other={other} call={call} />
      )}
      {call.at === "over" && <Notice says={problem} close={() => setProblem(null)} />}
    </>
  );
}
