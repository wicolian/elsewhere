import { nameOf, problems, promise, toTell, type Day, type TemperKey } from "day-rules";
import { useMemo, useState } from "react";
import { useAccount } from "../../live/account";
import { keepName, lastName } from "../../live/name";
import type { Clash, DayApp, Letter, Plan, Settled } from "../../live/types";
import { COPY_INKS } from "../../town/inks";
import { viewOf } from "../../town/view";
import { usePress } from "../../ui/Paper";
import { Pins, thingPins } from "../../ui/Pins";
import { TownPrint } from "../../ui/TownPrint";
import { Change } from "./Change";
import { WhoSends } from "./Mail";
import { Walk } from "./Walk";
import { agree, count, daysOf, madeBy, messages } from "./words";

/** How long full colour takes to run over the whole picture when a plan becomes real. */
const FLOOD = 1300;

type Props = { app: DayApp; real: Day; plan: Plan; back(): void };

/** Inside one copy: walk through it, change it, read what it would send, and make it real. */
export function OnePlan({ app, real, plan, back }: Props) {
  const { sample, mine } = app.state!;
  const day = app.usePlanDay(plan.key) ?? real;
  const clashes = app.useClashes(plan.key);
  const ink = COPY_INKS[app.plans!.indexOf(plan) % COPY_INKS.length]!;
  const [you, setYou] = useState(day.minute);
  const [picked, setPicked] = useState<string | null>(null);
  const [settled, setSettled] = useState<Settled>({});
  const [keeping, setKeeping] = useState(false);
  const account = useAccount();
  const [from, setFrom] = useState(() => app.state!.from ?? account.name ?? lastName());
  const press = usePress();

  const found = useMemo(() => problems(day), [day]);
  const misses = useMemo(() => promise(plan.key as TemperKey, real, day), [plan.key, real, day]);
  const yours = useMemo(() => toTell(real, day), [real, day]);
  const view = useMemo(() => viewOf(day, { real, you, found }), [day, real, you, found]);
  const days = useMemo(() => daysOf(app.plans!), [app.plans]);
  const also = agree(days.find((one) => one.plan === plan)?.same ?? []);
  const trouble = new Set(found.flatMap((problem) => problem.things));
  const open = clashes.some((clash) => !settled[clash.key]);

  const keep = async () => {
    setKeeping(true);
    if (app.owning && plan.letters.length) {
      keepName(from.trim());
      await app.owning.sign(from);
    }
    const print = press?.prints.get(plan.key);
    const reach = print?.rect ? Math.hypot(print.rect.w, print.rect.h) : 0;
    if (print && !press!.calm) await flood(print, reach);
    if (await app.keep(plan.key, settled)) return;
    if (print) print.flood = [0.5, 0.5, 0];
    setKeeping(false);
  };

  return (
    <div className="one" style={{ "--copy": ink } as React.CSSProperties}>
      <header className="title">
        <button type="button" className="quiet" onClick={back}>
          {days.length === 1 ? "Back" : `All ${count(days.length).toLowerCase()}`}
        </button>
        <h1>{plan.name}</h1>
        <p>{plan.says}</p>
        {misses && <p className="but">{misses}</p>}
        {plan.unkept.map(({ wish, says }) => (
          <p key={wish} className="but">
            {says}
          </p>
        ))}
        {also && <p>{also}</p>}
      </header>
      <div className="look">
        <TownPrint
          id={plan.key}
          view={view}
          ink={ink}
          full={0}
          order={9}
          className="town"
          label={plan.changes.map((one) => one.says).join(" ")}
        >
          <Pins print={plan.key} pins={thingPins(day, trouble, setPicked)} />
        </TownPrint>
        <Walk day={day} end={view.end} you={you} go={setYou} />
        {picked && (
          <Change
            key={picked}
            day={day}
            thing={picked}
            wrong={found.find((problem) => problem.things.includes(picked))?.says ?? null}
            pull={(name, args) => app.pull(plan.key, name, args)}
            close={() => setPicked(null)}
          />
        )}
      </div>
      <div className="sheet">
        <h2>What changes</h2>
        <ul className="changes">
          {plan.changes.map((change) => (
            <li key={change.says}>{change.says}</li>
          ))}
          {!plan.changes.length && <li>Nothing yet. Tap a stop to change it yourself.</li>}
        </ul>
        {plan.letters.length > 0 && (
          <>
            <h2>Who hears about it</h2>
            {app.owning?.mail && <WhoSends mail={app.owning.mail} />}
            {app.owning && (
              <label className="from">
                <span>From</span>
                <input
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                  maxLength={40}
                />
              </label>
            )}
            <ul className="letters">
              {plan.letters.map((letter) => (
                <Words
                  key={letter.to}
                  day={day}
                  letter={letter}
                  write={(text) => app.write(plan.key, letter.to, text)}
                />
              ))}
            </ul>
          </>
        )}
        {yours.length > 0 && (
          <>
            <h2>{plan.letters.length ? "And you tell them yourself" : "Who hears about it from you"}</h2>
            <ul className="changes">
              {yours.map(({ says }) => (
                <li key={says}>{says}</li>
              ))}
            </ul>
          </>
        )}
        <p className="by">
          {madeBy(plan)} {!found.length && "The checker found nothing wrong with it."}
        </p>
        <div className="commit">
          {found.length > 0 && (
            <p className="warn" role="status">
              {found[0]!.says}
            </p>
          )}
          {clashes.map((clash) => (
            <Settle
              key={clash.key}
              clash={clash}
              choice={settled[clash.key]}
              choose={(side) => setSettled((now) => ({ ...now, [clash.key]: side }))}
            />
          ))}
          <button
            type="button"
            className="go"
            onClick={keep}
            disabled={keeping || open || found.length > 0 || !mine}
          >
            {keeping ? "Making it real" : "Make this my day"}
          </button>
          <p>
            {messages(plan.letters.length, sample !== null || (app.owning?.mail?.on ?? false), yours.length)}{" "}
            Until then this is only a copy.
          </p>
        </div>
      </div>
    </div>
  );
}

const flood = (print: { flood: [number, number, number] }, reach: number) =>
  new Promise<void>((done) => {
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / FLOOD);
      print.flood = [0.5, 0.5, k * k * (3 - 2 * k) * reach];
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });

type SettleProps = { clash: Clash; choice: string | undefined; choose(side: "reality" | "world"): void };

/** The real day moved on while this copy was open. You say which side counts. */
function Settle({ clash, choice, choose }: SettleProps) {
  return (
    <fieldset className="settle">
      <legend>{clash.says}</legend>
      {(["reality", "world"] as const).map((side) => (
        <button key={side} type="button" aria-pressed={choice === side} onClick={() => choose(side)}>
          {side === "reality" ? "In your day:" : "In this plan:"} {clash[side]}
        </button>
      ))}
    </fieldset>
  );
}

function Words({ day, letter, write }: { day: Day; letter: Letter; write(text: string): void }) {
  const [text, setText] = useState(letter.text);
  const [shown, setShown] = useState(letter.text);
  if (shown !== letter.text) {
    setShown(letter.text);
    setText(letter.text);
  }
  return (
    <li>
      <label>
        <span>
          <b>{nameOf(day, letter.to)}</b> {letter.asks ? "has to say yes" : "only gets told"}
        </span>
        <textarea
          value={text}
          rows={3}
          maxLength={600}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => text.trim() && text !== letter.text && write(text)}
        />
      </label>
    </li>
  );
}
