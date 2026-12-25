import { nameOf, problems, type Day } from "day-rules";
import { useMemo, useRef, useState } from "react";
import type { DayApp, Letter, Plan } from "../../live/types";
import { COPY_INKS } from "../../town/inks";
import { viewOf } from "../../town/view";
import { usePress } from "../../ui/Paper";
import { Pins, thingPins } from "../../ui/Pins";
import { TownPrint } from "../../ui/TownPrint";
import { Change } from "./Change";
import { Walk } from "./Walk";
import { messages } from "./words";

/** How long full colour takes to run over the whole picture when a plan becomes real. */
const FLOOD = 1300;

/** Inside one copy: walk through it, change it, read what it would send, and make it real. */
export function OnePlan({ app, real, plan, back }: { app: DayApp; real: Day; plan: Plan; back(): void }) {
  const day = app.usePlanDay(plan.key) ?? real;
  const clashes = app.useClashes(plan.key);
  const place = app.plans!.findIndex((one) => one.key === plan.key);
  const ink = COPY_INKS[place % COPY_INKS.length]!;
  const [you, setYou] = useState(day.minute);
  const [picked, setPicked] = useState<string | null>(null);
  const [keeping, setKeeping] = useState(false);
  const press = usePress();
  const button = useRef<HTMLButtonElement>(null);

  const found = useMemo(() => problems(day), [day]);
  const view = useMemo(() => viewOf(day, { real, you, found }), [day, real, you, found]);
  const trouble = new Set(found.flatMap((problem) => problem.things));

  const keep = async () => {
    setKeeping(true);
    const print = press?.prints.get(plan.key);
    if (print?.rect && !press!.calm) await flood(print, Math.hypot(print.rect.w, print.rect.h));
    await app.keep(plan.key);
  };

  return (
    <div className="one" style={{ "--copy": ink } as React.CSSProperties}>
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
            pull={(name, args) => app.pull(plan.key, name, args)}
            close={() => setPicked(null)}
          />
        )}
      </div>
      <aside className="sheet">
        <button type="button" className="quiet back" onClick={back}>
          All eight
        </button>
        <h1>{plan.name}</h1>
        <p className="lead">{plan.says}</p>
        {found.length > 0 && (
          <div className="warn" role="status">
            <b>This no longer works.</b> {found[0]!.says}
          </div>
        )}
        <h2>What changes</h2>
        <ul className="changes">
          {plan.changes.map((change) => (
            <li key={change.says}>{change.says}</li>
          ))}
        </ul>
        {plan.letters.length > 0 && (
          <>
            <h2>Who hears about it</h2>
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
        {clashes.map((clash) => (
          <div className="warn" key={clash.key}>
            {clash.says}
          </div>
        ))}
        <div className="commit">
          <button
            type="button"
            ref={button}
            className="go"
            onClick={keep}
            disabled={keeping || found.length > 0}
          >
            {keeping ? "Making it real" : "Make this my day"}
          </button>
          <p>{messages(plan.letters.length)} Until then this is only a copy.</p>
        </div>
      </aside>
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
          onBlur={() => text !== letter.text && write(text)}
        />
      </label>
    </li>
  );
}
