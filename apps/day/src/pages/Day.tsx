import { needsPlan, problems, SAMPLES, type Day } from "day-rules";
import { useEffect, useMemo, useRef, useState } from "react";
import { InCopy } from "../live/day";
import type { DayApp } from "../live/types";
import { Stage } from "../land/Stage";
import { Strip } from "../land";
import { Header } from "../ui/Header";
import { reached } from "../site/count";
import { After } from "./day/After";
import { Eight } from "./day/Eight";
import { OnePlan } from "./day/OnePlan";
import { Original } from "./day/Original";
import { Owned } from "./day/Owned";
import { hasNews } from "./day/Calendar";
import { EIGHT, useSee } from "./day/see";

type Props = { app: DayApp; other?(sample: string): void; opening?: boolean };
export function DayPage({ app, other, opening }: Props) {
  const { state, plans, owning } = app;
  const [see, look] = useSee(plans);
  const [asking, ask] = useState(false);
  const [tools, show] = useState(false);
  const [kept, keep] = useState(false);
  const day = state?.day;
  const found = useMemo(() => (day ? problems(day) : []), [day]);
  // Something is broken, or the day is not yet what you asked for.
  const wants = useMemo(() => !!day && needsPlan(day), [day]);
  const again = useRef<number>(undefined);
  const history = useRef(new Set<string>());
  const previous = useRef<string>(undefined);
  const solve = () => {
    if (plans) return look(EIGHT);
    if (!asking) {
      ask(true);
      app.solve();
    }
  };
  useEffect(() => {
    if (!asking) return;
    if (plans) {
      ask(false);
      look(EIGHT);
      return;
    }
    const wait = setTimeout(() => ask(false), 9000);
    return () => clearTimeout(wait);
  }, [asking, plans, look]);
  useEffect(() => {
    if (!state || state.reading || plans || again.current === undefined) return;
    const heard = !state.unsure.length || known(state.day) > again.current;
    again.current = undefined;
    if (heard && wants && !state.questions.length) solve();
  });
  // A refusal is new information. Never launch another round on refresh,
  // in a guest tab, or just because a previous refusal is still displayed.
  const no = state?.letters.find((l) => l.state === "no" && history.current.has(l.id ?? l.to));
  useEffect(() => {
    if (!state?.mine || plans || !no || !found.length || state.reading) return;
    const id = setTimeout(() => {
      history.current.delete(no.id ?? no.to);
      solve();
    }, 1900);
    return () => clearTimeout(id);
  }, [no?.id, no?.to, plans, found.length, state?.reading, state?.mine]);
  useEffect(() => {
    if (state?.id !== previous.current) {
      history.current.clear();
      keep(false);
      previous.current = state?.id;
    }
    for (const l of state?.letters ?? []) if (l.state === "sent") history.current.add(l.id ?? l.to);
  }, [state]);
  const at = see ?? (state?.mine ? null : EIGHT);
  const chosen = plans?.find((p) => p.key === at && !p.failed && p.doing === null);
  const after =
    state &&
    !found.length &&
    !state.questions.length &&
    (kept ||
      state.letters.length ||
      state.yours.length ||
      (owning?.calendar && hasNews(owning.calendar.due)));
  const view = chosen ? "plan" : plans && at ? "eight" : after ? "kept" : "day";
  useEffect(() => {
    window.scrollTo(0, 0);
    const title = document.querySelector<HTMLElement>(".day main h1");
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  }, [view]);
  if (!state || !day || opening || !state.id)
    return (
      <div className="day">
        <Header />
        <main className="opening" role="status">
          <h1>{opening ? "School just called. Leo has a fever." : "Opening your day"}</h1>
          {opening && (
            <>
              <Strip day={SAMPLES[0]!.day} className="arrival" />
              <p>Opening eight copies</p>
            </>
          )}
        </main>
      </div>
    );
  const reset = () => {
    keep(false);
    ask(false);
    show(false);
    app.restart();
  };
  const local = { ...app, restart: reset };
  const select = (key: string) => {
    reached("opened a plan", { plan: key });
    look(key);
  };
  return (
    <div className={"day " + view}>
      <Header />
      {(view === "eight" || view === "plan") && (
        <aside className="real-day">
          <span>Your day now</span>
          <Strip day={day} />
        </aside>
      )}
      <Stage>
        {chosen ? (
          <InCopy plan={chosen}>
            <OnePlan
              key={chosen.key}
              app={{
                ...local,
                async keep(k, s) {
                  const ok = await app.keep(k, s);
                  if (ok) keep(true);
                  return ok;
                },
              }}
              real={day}
              plan={chosen}
              back={() => look(EIGHT)}
            />
          </InCopy>
        ) : plans && at ? (
          <Eight
            app={local}
            real={day}
            plans={plans}
            open={select}
            back={() => look(null)}
            help={(text) => {
              again.current = known(day);
              app.tell(text);
            }}
            takeBack={(wish) => {
              again.current = 0;
              app.takeBack(wish);
            }}
          />
        ) : after ? (
          <After app={local} />
        ) : (
          <Original app={local} found={found} wants={wants} solve={solve} asking={asking} />
        )}
      </Stage>
      {state.mine && (
        <div className="day-tools">
          {owning && (
            <button className="quiet" onClick={() => show(!tools)} aria-expanded={tools}>
              Day options
            </button>
          )}
          {state.sample && other && (
            <button className="quiet" onClick={() => show(!tools)} aria-expanded={tools}>
              Other days
            </button>
          )}
          {day.things.length > 0 && !(view === "eight" && state.sample) && (
            <button className="quiet" onClick={reset}>
              {state.sample ? "Start over" : "Another day"}
            </button>
          )}
          {tools && owning && <Owned owning={owning} state={state} />}
          {tools && state.sample && other && (
            <div className="more-days">
              {SAMPLES.filter((s) => s.key !== state.sample!.key).map((s) => (
                <button
                  className="quiet"
                  onClick={() => {
                    show(false);
                    other(s.key);
                  }}
                  key={s.key}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Goes up when somebody comes in, or says when they are busy, or you ask for something. */
const known = ({ people, blocks, wishes = [] }: Day) => people.length + blocks.length + wishes.length;
