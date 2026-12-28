import { needsPlan, problems, SAMPLES, type Day } from "day-rules";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { InCopy } from "../live/day";
import type { DayApp, Plan } from "../live/types";
import { Stage } from "../land/Stage";
import { Strip } from "../land";
import { nameOf } from "day-rules";
import { Header } from "../ui/Header";
import { reached } from "../site/count";
import { After, type Spoken } from "./day/After";
import { Call, type Calling } from "./day/Call";
import { helps } from "./day/Phone";
import { Eight } from "./day/Eight";
import { OnePlan } from "./day/OnePlan";
import { Original } from "./day/Original";
import { Owned } from "./day/Owned";
import { TextThis } from "./day/TextIt";
import { hasNews } from "./day/Calendar";
import { EIGHT, useSee } from "./day/see";
import { refusal, type Refusal } from "./day/words";

/** `call`: the sample still has to begin, with the phone. Ends the call for good. */
type Props = { app: DayApp; other?(sample: string): void; call?: Calling };
export function DayPage({ app, other, call }: Props) {
  const { state, plans, owning } = app;
  const [asking, ask] = useState(false);
  // Between what you ask and the next eight there are none for a moment. The ones you spoke to stay until then.
  const [asked, hear] = useState<Asked | null>(null);
  const [see, look] = useSee(plans, !!asked && (!!state?.reading || asking));
  const [tools, show] = useState(false);
  /** Straight to the messages, without a walk through the plan first. */
  const [straight, go] = useState(false);
  const [kept, keep] = useState(false);
  /** They took the call with the sound on, so whoever has the best plan may tell them, once. */
  const [listens, listen] = useState(false);
  /** And whoever has the best plan after a no may tell them too, unless they have pressed stop. */
  const hears = useRef(false);
  /** Who argued in this round, and who did before it. */
  const argues = useRef<string[]>([]);
  const [past, leave] = useState<string[]>([]);
  const argue = useCallback((keys: string[]) => void (argues.current = [...argues.current, ...keys]), []);
  const nextRound = () => {
    const now = argues.current;
    leave((before) => [...before, ...now]);
    argues.current = [];
  };
  /** The planner they agree with, until the next eight begin. */
  const [sided, side] = useState<string>();
  const [spoken, speak] = useState<Spoken | null>(null);
  /** Who could not help, and that in a sentence, so that the next eight begin with that. */
  const [without, blame] = useState<Refusal | null>(null);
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
      side(undefined);
      nextRound();
      void Promise.resolve(app.solve()).then((begins) => begins === false && ask(false));
    }
  };
  useEffect(() => {
    // First they finish what they are saying.
    if (!asking || spoken) return;
    if (plans) {
      ask(false);
      look(EIGHT);
    }
  }, [asking, plans, look, spoken]);
  useEffect(() => {
    if (!asking || spoken) return;
    const wait = setTimeout(() => ask(false), 9000);
    return () => clearTimeout(wait);
  }, [asking, spoken]);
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
    // The eight begin while somebody is still saying sorry.
    const id = setTimeout(
      () => {
        history.current.delete(no.id ?? no.to);
        listen(hears.current);
        blame({
          ...{ who: no.to, says: refusal(nameOf(state.day, no.to), no.refused) },
          isAll: !no.refused.length,
        });
        solve();
      },
      spoken ? 500 : 1900,
    );
    return () => clearTimeout(id);
  }, [no?.id, no?.to, plans, found.length, state?.reading, state?.mine, !!spoken]);
  // On a sample day the app says no for whoever you leave waiting. That gets a face too.
  const told = useRef(new Set<string>());
  useEffect(() => {
    if (!no || !state?.sample || !state.mine) return;
    const id = no.id ?? no.to;
    if (told.current.has(id)) return;
    told.current.add(id);
    speak(
      (now) =>
        now ?? {
          ...{ letter: no, yes: false, refused: no.refused },
          ...{ note: no.note ?? "Sorry, I can’t.", helps: helps(state.day, no.to) },
        },
    );
  }, [no, state?.sample, state?.mine]);
  useEffect(() => {
    if (state?.id !== previous.current) {
      history.current.clear();
      told.current.clear();
      speak(null);
      blame(null);
      keep(false);
      side(undefined);
      leave([]);
      argues.current = [];
      previous.current = state?.id;
    }
    for (const l of state?.letters ?? []) if (l.state === "sent") history.current.add(l.id ?? l.to);
  }, [state]);
  const at = see ?? (state?.mine ? null : EIGHT);
  // A planner may start again on a plan that you have open. You stay where you are, and see what it does.
  const [inside, enter] = useState<string>();
  const chosen = plans?.find((p) => p.key === at && !p.failed && (p.doing === null || p.key === inside));
  if (chosen?.key !== inside) enter(chosen?.key);
  // Others may still be sent back to make theirs different. Not this one: you are reading it.
  const holds = chosen && state?.mine ? chosen : undefined,
    now = useRef({ see, look });
  now.current = { see, look };
  useEffect(() => {
    if (!holds) return;
    void app.open(holds.key).then((stays) => {
      if (!stays && now.current.see === holds.key) now.current.look(EIGHT);
    });
  }, [holds?.key, holds?.world]);
  // They start the moment you ask, and not when the server has closed the plans you had.
  const isOver = !!asked?.world && plans?.[0]?.world === asked.world;
  const eight = (isOver ? null : plans) ?? (see === EIGHT && asked ? asked.plans : null);
  const after =
    state &&
    (spoken || (!found.length && !state.questions.length)) &&
    (spoken ||
      kept ||
      state.letters.length ||
      state.yours.length ||
      (owning?.calendar && hasNews(owning.calendar.due)));
  const view = chosen ? "plan" : eight && at ? "eight" : after ? "kept" : "day";
  // The eight may stand ready behind the call. Then the view is the same when it ends, and the page is still another one.
  const isCalling = !!call && call.at !== "over";
  useEffect(() => {
    window.scrollTo(0, 0);
    const title = document.querySelector<HTMLElement>(".day main h1");
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  }, [view, isCalling]);
  if (call && isCalling)
    return (
      <div className="day kept">
        <Header />
        <Stage>
          <Call
            call={call}
            ready={!!plans && plans.length > 0}
            done={() => {
              hears.current = call.isHeard;
              listen(call.isHeard);
              call.go("over");
            }}
          />
        </Stage>
      </div>
    );
  if (!state || !day || !state.id)
    return (
      <div className="day">
        <Header />
        <main className="opening" role="status">
          <h1>Opening your day</h1>
        </main>
      </div>
    );
  const reset = () => {
    keep(false);
    speak(null);
    blame(null);
    ask(false);
    show(false);
    hear(null);
    side(undefined);
    leave([]);
    argues.current = [];
    app.restart();
  };
  const local = { ...app, restart: reset };
  // Not while they choose a plan: then that is the one thing to do.
  const phone =
    (view === "day" || view === "kept") && !state.reading && !asking ? (owning?.phone ?? null) : null;
  const select = (key: string, isSure = false) => {
    reached("opened a plan", { plan: key });
    go(isSure);
    listen(false);
    hear(null);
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
                  if (ok) {
                    keep(true);
                    blame(null);
                  }
                  return ok;
                },
              }}
              real={day}
              plan={chosen}
              straight={straight}
              back={() => look(EIGHT)}
            />
          </InCopy>
        ) : eight && at ? (
          <Eight
            app={local}
            real={day}
            plans={eight}
            without={without}
            listens={listens}
            heard={(isWelcome) => {
              hears.current &&= isWelcome;
              listen(false);
            }}
            sided={sided}
            side={side}
            past={past}
            argue={argue}
            open={select}
            back={() => look(null)}
            said={asked?.says}
            help={async (text) => {
              again.current = known(day);
              side(undefined);
              nextRound();
              hear(startingOver(eight, text));
              const isHeard = await app.tell(text);
              if (!isHeard) hear(null);
              return isHeard;
            }}
            takeBack={(wish) => {
              again.current = 0;
              side(undefined);
              nextRound();
              hear(startingOver(eight));
              app.takeBack(wish);
            }}
            giveUp={async (things) => {
              side(undefined);
              nextRound();
              hear(startingOver(eight));
              for (const thing of things.slice(1)) await app.giveUp(thing);
              again.current = 0;
              await app.giveUp(things[0]!);
            }}
            letHelp={(thing, who) => {
              again.current = 0;
              side(undefined);
              nextRound();
              hear(startingOver(eight));
              void app.letHelp(thing, who);
            }}
            friendHelps={() => {
              again.current = 0;
              side(undefined);
              nextRound();
              hear(startingOver(eight));
              void app.bringFriend();
            }}
          />
        ) : after ? (
          <After app={local} spoken={spoken} speak={speak} />
        ) : (
          <Original
            app={local}
            // What you choose is the last thing that was missing, so the eight begin at once.
            onward={(done) => void Promise.resolve(done).then(() => state.sample || solve())}
            found={found}
            wants={wants}
            solve={solve}
            asking={asking || (!!no && !!found.length)}
            phone={phone}
          />
        )}
      </Stage>
      {phone && view === "kept" && <TextThis phone={phone} />}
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
          {tools && owning && <Owned owning={owning} state={state} phone={phone ? null : owning.phone} />}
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

/** Their copies are gone by the time the next eight begin. */
const startingOver = (plans: Plan[], says?: string): Asked => ({
  plans: plans.map((plan) => ({ ...plan, doing: "Reading what you said", rank: null, world: null })),
  world: plans[0]?.world ?? null,
  says,
});
/** `world`: one of the copies that are over. `says`: what you told all eight, in your own words. */
type Asked = { plans: Plan[]; world: string | null; says: string | undefined };
